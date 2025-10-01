import { MagentoClient, MagentoProduct, MagentoCategory } from '../magento-client.js';

export class CatalogTools {
  constructor(private client: MagentoClient) {}

  /**
   * Get all products with full details for analysis
   * This provides raw data that ChatGPT can analyze dynamically
   */
  async getAllProducts(filters?: Array<{ field: string; value: any; condition_type?: string }>, 
                      pageSize?: number, 
                      currentPage?: number): Promise<{
    items: MagentoProduct[];
    total_count: number;
    current_page?: number;
    page_size?: number;
  }> {
    try {
      console.log(`🛍️ CatalogTools.getAllProducts called with:`);
      console.log(`   filters:`, filters);
      console.log(`   pageSize:`, pageSize);
      console.log(`   currentPage:`, currentPage);
      
      // Magento requires searchCriteria, so provide defaults if none specified
      const searchCriteria = this.client.buildSearchCriteria(
        filters || [], 
        pageSize || 20, // Default page size
        currentPage || 1 // Default to first page
      );
      
      console.log(`🔍 Built searchCriteria:`, JSON.stringify(searchCriteria, null, 2));
      
      const result = await this.client.getProducts(searchCriteria);
      
      console.log(`✅ Got products result:`, {
        total_count: result.total_count,
        items_length: result.items?.length
      });
      
      return {
        items: result.items,
        total_count: result.total_count,
        current_page: currentPage,
        page_size: pageSize
      };
    } catch (error) {
      console.error(`❌ CatalogTools.getAllProducts error:`, error);
      throw new Error(`Failed to get products: ${error}`);
    }
  }

  /**
   * Get all categories with full hierarchy for analysis
   * This provides raw data that ChatGPT can analyze dynamically
   */
  async getAllCategories(): Promise<{
    root_category: MagentoCategory;
    flattened_categories: Array<{
      id: number;
      name: string;
      parent_id: number;
      level: number;
      is_active: boolean;
      product_count: number;
      created_at: string;
      updated_at: string;
      position: number;
    }>;
    total_count: number;
    active_count: number;
  }> {
    try {
      const rootCategory = await this.client.getCategories();
      const flatCategories = this.flattenCategories(rootCategory);
      
      const simplifiedCategories = flatCategories.map(cat => ({
        id: cat.id,
        name: cat.name,
        parent_id: cat.parent_id,
        level: cat.level,
        is_active: cat.is_active,
        product_count: cat.product_count,
        created_at: cat.created_at,
        updated_at: cat.updated_at,
        position: cat.position
      }));

      return {
        root_category: rootCategory,
        flattened_categories: simplifiedCategories,
        total_count: flatCategories.length,
        active_count: flatCategories.filter(cat => cat.is_active).length
      };
    } catch (error) {
      throw new Error(`Failed to get categories: ${error}`);
    }
  }

  /**
   * Analyze products with custom filtering and grouping
   * This allows ChatGPT to request specific analysis on the fly
   */
  async analyzeProducts(analysisConfig: {
    filters?: Array<{ field: string; value: any; condition_type?: string }>;
    groupBy?: string; // Field to group by (e.g., 'type_id', 'status')
    metrics?: string[]; // Metrics to calculate (e.g., 'count', 'avg_price', 'total_value')
    includeDetails?: boolean; // Whether to include full product details
  }): Promise<{
    summary: {
      total_count: number;
      groups?: { [key: string]: any };
      metrics?: { [key: string]: any };
    };
    products?: MagentoProduct[];
  }> {
    try {
      const searchCriteria = analysisConfig.filters ? 
        this.client.buildSearchCriteria(analysisConfig.filters) : undefined;
      const result = await this.client.getProducts(searchCriteria);
      
      const summary: any = {
        total_count: result.items.length
      };

      // Group by specified field
      if (analysisConfig.groupBy) {
        const groups: { [key: string]: MagentoProduct[] } = {};
        result.items.forEach(product => {
          const groupValue = this.getProductFieldValue(product, analysisConfig.groupBy!);
          const key = String(groupValue);
          if (!groups[key]) groups[key] = [];
          groups[key].push(product);
        });

        summary.groups = {};
        Object.entries(groups).forEach(([key, products]) => {
          summary.groups[key] = {
            count: products.length,
            percentage: Math.round((products.length / result.items.length) * 100 * 100) / 100
          };
        });
      }

      // Calculate metrics
      if (analysisConfig.metrics) {
        summary.metrics = {};
        analysisConfig.metrics.forEach(metric => {
          switch (metric) {
            case 'avg_price':
              const prices = result.items.map(p => p.price).filter(p => p > 0);
              summary.metrics.avg_price = prices.length > 0 ? 
                Math.round((prices.reduce((sum, p) => sum + p, 0) / prices.length) * 100) / 100 : 0;
              break;
            case 'price_range':
              const allPrices = result.items.map(p => p.price).filter(p => p > 0);
              summary.metrics.price_range = allPrices.length > 0 ? {
                min: Math.min(...allPrices),
                max: Math.max(...allPrices)
              } : { min: 0, max: 0 };
              break;
            case 'without_images':
              summary.metrics.without_images = result.items.filter(p => 
                !p.media_gallery_entries || 
                p.media_gallery_entries.length === 0 ||
                p.media_gallery_entries.every(entry => entry.disabled)
              ).length;
              break;
          }
        });
      }

      return {
        summary,
        products: analysisConfig.includeDetails ? result.items : undefined
      };
    } catch (error) {
      throw new Error(`Failed to analyze products: ${error}`);
    }
  }

  /**
   * Analyze categories with custom filtering and grouping
   */
  async analyzeCategories(analysisConfig: {
    filters?: Array<{ field: string; value: any; condition_type?: string }>;
    groupBy?: string; // Field to group by (e.g., 'level', 'is_active')
    metrics?: string[]; // Metrics to calculate (e.g., 'avg_product_count', 'empty_categories')
  }): Promise<{
    summary: {
      total_count: number;
      groups?: { [key: string]: any };
      metrics?: { [key: string]: any };
    };
    categories: Array<{
      id: number;
      name: string;
      level: number;
      is_active: boolean;
      product_count: number;
    }>;
  }> {
    try {
      const rootCategory = await this.client.getCategories();
      let categories = this.flattenCategories(rootCategory);

      // Apply filters
      if (analysisConfig.filters) {
        categories = categories.filter(category => {
          return analysisConfig.filters!.every(filter => {
            const fieldValue = this.getCategoryFieldValue(category, filter.field);
            return this.matchesFilter(fieldValue, filter.value, filter.condition_type || 'eq');
          });
        });
      }

      const summary: any = {
        total_count: categories.length
      };

      // Group by specified field
      if (analysisConfig.groupBy) {
        const groups: { [key: string]: MagentoCategory[] } = {};
        categories.forEach(category => {
          const groupValue = this.getCategoryFieldValue(category, analysisConfig.groupBy!);
          const key = String(groupValue);
          if (!groups[key]) groups[key] = [];
          groups[key].push(category);
        });

        summary.groups = {};
        Object.entries(groups).forEach(([key, cats]) => {
          summary.groups[key] = {
            count: cats.length,
            percentage: Math.round((cats.length / categories.length) * 100 * 100) / 100
          };
        });
      }

      // Calculate metrics
      if (analysisConfig.metrics) {
        summary.metrics = {};
        analysisConfig.metrics.forEach(metric => {
          switch (metric) {
            case 'avg_product_count':
              const productCounts = categories.map(c => c.product_count);
              summary.metrics.avg_product_count = productCounts.length > 0 ? 
                Math.round((productCounts.reduce((sum, c) => sum + c, 0) / productCounts.length) * 100) / 100 : 0;
              break;
            case 'empty_categories':
              summary.metrics.empty_categories = categories.filter(c => c.product_count === 0).length;
              break;
            case 'low_product_categories':
              const threshold = 20; // Can be made configurable
              summary.metrics.low_product_categories = categories.filter(c => c.product_count < threshold && c.product_count > 0).length;
              break;
          }
        });
      }

      return {
        summary,
        categories: categories.map(c => ({
          id: c.id,
          name: c.name,
          level: c.level,
          is_active: c.is_active,
          product_count: c.product_count
        }))
      };
    } catch (error) {
      throw new Error(`Failed to analyze categories: ${error}`);
    }
  }

  private getProductFieldValue(product: MagentoProduct, field: string): any {
    switch (field) {
      case 'type_id': return product.type_id;
      case 'status': return product.status;
      case 'price': return product.price;
      case 'created_at': return product.created_at;
      case 'updated_at': return product.updated_at;
      default:
        // Check custom attributes
        const customAttr = product.custom_attributes?.find(attr => attr.attribute_code === field);
        return customAttr ? customAttr.value : null;
    }
  }

  private getCategoryFieldValue(category: MagentoCategory, field: string): any {
    switch (field) {
      case 'level': return category.level;
      case 'is_active': return category.is_active;
      case 'product_count': return category.product_count;
      case 'parent_id': return category.parent_id;
      case 'position': return category.position;
      default: return null;
    }
  }

  private matchesFilter(fieldValue: any, filterValue: any, conditionType: string): boolean {
    switch (conditionType) {
      case 'eq': return fieldValue == filterValue;
      case 'neq': return fieldValue != filterValue;
      case 'gt': return fieldValue > filterValue;
      case 'gteq': return fieldValue >= filterValue;
      case 'lt': return fieldValue < filterValue;
      case 'lteq': return fieldValue <= filterValue;
      case 'like': return String(fieldValue).toLowerCase().includes(String(filterValue).toLowerCase());
      default: return fieldValue == filterValue;
    }
  }

  private flattenCategories(category: MagentoCategory): MagentoCategory[] {
    const result: MagentoCategory[] = [category];
    
    if (category.children_data && category.children_data.length > 0) {
      category.children_data.forEach(child => {
        result.push(...this.flattenCategories(child));
      });
    }
    
    return result;
  }
}
