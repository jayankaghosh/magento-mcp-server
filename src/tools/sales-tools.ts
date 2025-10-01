import { MagentoClient, MagentoOrder, MagentoOrderItem } from '../magento-client.js';

export class SalesTools {
  constructor(private client: MagentoClient) {}

  /**
   * Get all orders with full details for analysis
   * This provides raw data that ChatGPT can analyze dynamically
   */
  async getAllOrders(filters?: Array<{ field: string; value: any; condition_type?: string }>, 
                    pageSize?: number, 
                    currentPage?: number): Promise<{
    items: MagentoOrder[];
    total_count: number;
    current_page?: number;
    page_size?: number;
  }> {
    try {
      // Magento requires searchCriteria, so provide defaults if none specified
      const searchCriteria = this.client.buildSearchCriteria(
        filters || [], 
        pageSize || 20, // Default page size
        currentPage || 1 // Default to first page
      );
      const result = await this.client.getOrders(searchCriteria);
      
      return {
        items: result.items,
        total_count: result.total_count,
        current_page: currentPage,
        page_size: pageSize
      };
    } catch (error) {
      throw new Error(`Failed to get orders: ${error}`);
    }
  }

  /**
   * Analyze orders with custom filtering, grouping, and metrics
   * This allows ChatGPT to request specific analysis on the fly
   */
  async analyzeOrders(analysisConfig: {
    filters?: Array<{ field: string; value: any; condition_type?: string }>;
    groupBy?: string; // Field to group by (e.g., 'status', 'customer_id', 'created_at')
    groupByTimeUnit?: 'day' | 'week' | 'month' | 'year'; // For date-based grouping
    metrics?: string[]; // Metrics to calculate (e.g., 'avg_order_value', 'total_revenue', 'order_count')
    includeDetails?: boolean; // Whether to include full order details
    sortBy?: string; // Field to sort by
    sortDirection?: 'ASC' | 'DESC';
    limit?: number; // Limit results
  }): Promise<{
    summary: {
      total_count: number;
      total_revenue: number;
      average_order_value: number;
      groups?: { [key: string]: any };
      metrics?: { [key: string]: any };
    };
    orders?: MagentoOrder[];
  }> {
    try {
      const searchCriteria = analysisConfig.filters ? 
        this.client.buildSearchCriteria(analysisConfig.filters) : undefined;
      const result = await this.client.getOrders(searchCriteria);
      
      const totalRevenue = result.items.reduce((sum, order) => sum + order.grand_total, 0);
      const avgOrderValue = result.items.length > 0 ? totalRevenue / result.items.length : 0;

      const summary: any = {
        total_count: result.items.length,
        total_revenue: Math.round(totalRevenue * 100) / 100,
        average_order_value: Math.round(avgOrderValue * 100) / 100
      };

      // Group by specified field
      if (analysisConfig.groupBy) {
        const groups: { [key: string]: MagentoOrder[] } = {};
        
        result.items.forEach(order => {
          let groupValue: string;
          
          if (analysisConfig.groupBy === 'created_at' && analysisConfig.groupByTimeUnit) {
            groupValue = this.getTimeGroupKey(order.created_at, analysisConfig.groupByTimeUnit);
          } else {
            groupValue = String(this.getOrderFieldValue(order, analysisConfig.groupBy!));
          }
          
          if (!groups[groupValue]) groups[groupValue] = [];
          groups[groupValue].push(order);
        });

        summary.groups = {};
        Object.entries(groups).forEach(([key, orders]) => {
          const groupRevenue = orders.reduce((sum, order) => sum + order.grand_total, 0);
          summary.groups[key] = {
            count: orders.length,
            percentage: Math.round((orders.length / result.items.length) * 100 * 100) / 100,
            total_revenue: Math.round(groupRevenue * 100) / 100,
            average_order_value: Math.round((groupRevenue / orders.length) * 100) / 100
          };
        });
      }

      // Calculate custom metrics
      if (analysisConfig.metrics) {
        summary.metrics = {};
        analysisConfig.metrics.forEach(metric => {
          switch (metric) {
            case 'order_value_distribution':
              summary.metrics.order_value_distribution = this.calculateOrderValueDistribution(result.items);
              break;
            case 'customer_frequency':
              summary.metrics.customer_frequency = this.calculateCustomerFrequency(result.items);
              break;
            case 'product_performance':
              summary.metrics.product_performance = this.calculateProductPerformance(result.items);
              break;
            case 'time_patterns':
              summary.metrics.time_patterns = this.calculateTimePatterns(result.items);
              break;
          }
        });
      }

      // Sort and limit if specified
      let orders = result.items;
      if (analysisConfig.sortBy) {
        orders = this.sortOrders(orders, analysisConfig.sortBy, analysisConfig.sortDirection || 'DESC');
      }
      if (analysisConfig.limit) {
        orders = orders.slice(0, analysisConfig.limit);
      }

      return {
        summary,
        orders: analysisConfig.includeDetails ? orders : undefined
      };
    } catch (error) {
      throw new Error(`Failed to analyze orders: ${error}`);
    }
  }

  /**
   * Analyze product sales performance
   */
  async analyzeProductSales(analysisConfig: {
    filters?: Array<{ field: string; value: any; condition_type?: string }>;
    groupBy?: 'product_id' | 'sku' | 'product_type';
    metrics?: string[]; // 'quantity_sold', 'revenue', 'order_frequency', 'avg_price'
    sortBy?: 'quantity' | 'revenue' | 'orders';
    limit?: number;
    includeProductDetails?: boolean;
  }): Promise<{
    summary: {
      total_products_sold: number;
      total_quantity_sold: number;
      total_revenue: number;
      unique_products: number;
    };
    products: Array<{
      product_id: number;
      sku: string;
      name: string;
      quantity_sold: number;
      revenue: number;
      order_count: number;
      average_price: number;
      first_sale_date: string;
      last_sale_date: string;
    }>;
  }> {
    try {
      const searchCriteria = analysisConfig.filters ? 
        this.client.buildSearchCriteria(analysisConfig.filters) : undefined;
      const result = await this.client.getOrders(searchCriteria);
      
      const productStats: { [key: number]: {
        sku: string;
        name: string;
        quantity_sold: number;
        revenue: number;
        order_count: number;
        prices: number[];
        sale_dates: string[];
      } } = {};

      result.items.forEach(order => {
        order.items.forEach(item => {
          if (!productStats[item.product_id]) {
            productStats[item.product_id] = {
              sku: item.sku,
              name: item.name,
              quantity_sold: 0,
              revenue: 0,
              order_count: 0,
              prices: [],
              sale_dates: []
            };
          }
          
          productStats[item.product_id].quantity_sold += item.qty_ordered;
          productStats[item.product_id].revenue += item.row_total;
          productStats[item.product_id].order_count += 1;
          productStats[item.product_id].prices.push(item.price);
          productStats[item.product_id].sale_dates.push(order.created_at);
        });
      });

      const products = Object.entries(productStats).map(([productId, stats]) => ({
        product_id: parseInt(productId),
        sku: stats.sku,
        name: stats.name,
        quantity_sold: stats.quantity_sold,
        revenue: Math.round(stats.revenue * 100) / 100,
        order_count: stats.order_count,
        average_price: Math.round((stats.prices.reduce((sum, p) => sum + p, 0) / stats.prices.length) * 100) / 100,
        first_sale_date: stats.sale_dates.sort()[0],
        last_sale_date: stats.sale_dates.sort().reverse()[0]
      }));

      // Sort products
      if (analysisConfig.sortBy) {
        products.sort((a, b) => {
          switch (analysisConfig.sortBy) {
            case 'quantity': return b.quantity_sold - a.quantity_sold;
            case 'revenue': return b.revenue - a.revenue;
            case 'orders': return b.order_count - a.order_count;
            default: return b.quantity_sold - a.quantity_sold;
          }
        });
      }

      // Limit results
      const limitedProducts = analysisConfig.limit ? products.slice(0, analysisConfig.limit) : products;

      const summary = {
        total_products_sold: products.length,
        total_quantity_sold: products.reduce((sum, p) => sum + p.quantity_sold, 0),
        total_revenue: Math.round(products.reduce((sum, p) => sum + p.revenue, 0) * 100) / 100,
        unique_products: products.length
      };

      return {
        summary,
        products: limitedProducts
      };
    } catch (error) {
      throw new Error(`Failed to analyze product sales: ${error}`);
    }
  }

  private getOrderFieldValue(order: MagentoOrder, field: string): any {
    switch (field) {
      case 'status': return order.status;
      case 'state': return order.state;
      case 'customer_id': return order.customer_id || 'guest';
      case 'customer_email': return order.customer_email;
      case 'grand_total': return order.grand_total;
      case 'created_at': return order.created_at;
      case 'updated_at': return order.updated_at;
      default: return null;
    }
  }

  private getTimeGroupKey(dateString: string, unit: 'day' | 'week' | 'month' | 'year'): string {
    const date = new Date(dateString);
    
    switch (unit) {
      case 'day':
        return date.toISOString().split('T')[0]; // YYYY-MM-DD
      case 'week':
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        return `Week of ${weekStart.toISOString().split('T')[0]}`;
      case 'month':
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      case 'year':
        return String(date.getFullYear());
      default:
        return dateString;
    }
  }

  private calculateOrderValueDistribution(orders: MagentoOrder[]): { [key: string]: number } {
    const ranges = {
      '0-50': 0,
      '51-100': 0,
      '101-250': 0,
      '251-500': 0,
      '501-1000': 0,
      '1000+': 0
    };

    orders.forEach(order => {
      const value = order.grand_total;
      if (value <= 50) ranges['0-50']++;
      else if (value <= 100) ranges['51-100']++;
      else if (value <= 250) ranges['101-250']++;
      else if (value <= 500) ranges['251-500']++;
      else if (value <= 1000) ranges['501-1000']++;
      else ranges['1000+']++;
    });

    return ranges;
  }

  private calculateCustomerFrequency(orders: MagentoOrder[]): { [key: string]: number } {
    const customerOrderCounts: { [key: string]: number } = {};
    
    orders.forEach(order => {
      const customerId = order.customer_id?.toString() || order.customer_email;
      customerOrderCounts[customerId] = (customerOrderCounts[customerId] || 0) + 1;
    });

    const frequency = {
      'one_time': 0,
      'repeat_2_4': 0,
      'loyal_5_plus': 0
    };

    Object.values(customerOrderCounts).forEach(count => {
      if (count === 1) frequency.one_time++;
      else if (count <= 4) frequency.repeat_2_4++;
      else frequency.loyal_5_plus++;
    });

    return frequency;
  }

  private calculateProductPerformance(orders: MagentoOrder[]): { total_unique_products: number; avg_products_per_order: number } {
    const allProducts = new Set<number>();
    let totalItems = 0;

    orders.forEach(order => {
      order.items.forEach(item => {
        allProducts.add(item.product_id);
        totalItems += item.qty_ordered;
      });
    });

    return {
      total_unique_products: allProducts.size,
      avg_products_per_order: Math.round((totalItems / orders.length) * 100) / 100
    };
  }

  private calculateTimePatterns(orders: MagentoOrder[]): { [key: string]: number } {
    const patterns: { [key: string]: number } = {
      'Monday': 0, 'Tuesday': 0, 'Wednesday': 0, 'Thursday': 0,
      'Friday': 0, 'Saturday': 0, 'Sunday': 0
    };

    orders.forEach(order => {
      const dayOfWeek = new Date(order.created_at).toLocaleDateString('en-US', { weekday: 'long' });
      if (patterns[dayOfWeek] !== undefined) {
        patterns[dayOfWeek]++;
      }
    });

    return patterns;
  }

  private sortOrders(orders: MagentoOrder[], sortBy: string, direction: 'ASC' | 'DESC'): MagentoOrder[] {
    return orders.sort((a, b) => {
      let aValue: any, bValue: any;
      
      switch (sortBy) {
        case 'grand_total':
          aValue = a.grand_total;
          bValue = b.grand_total;
          break;
        case 'created_at':
          aValue = new Date(a.created_at).getTime();
          bValue = new Date(b.created_at).getTime();
          break;
        case 'total_qty_ordered':
          aValue = a.total_qty_ordered;
          bValue = b.total_qty_ordered;
          break;
        default:
          return 0;
      }

      if (direction === 'ASC') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });
  }
}
