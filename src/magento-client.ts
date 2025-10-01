import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { CONFIG } from './config.js';

export interface MagentoProduct {
  id: number;
  sku: string;
  name: string;
  price: number;
  status: number;
  type_id: string;
  created_at: string;
  updated_at: string;
  media_gallery_entries?: Array<{
    id: number;
    media_type: string;
    label: string;
    position: number;
    disabled: boolean;
    types: string[];
    file: string;
  }>;
  custom_attributes?: Array<{
    attribute_code: string;
    value: any;
  }>;
}

export interface MagentoCategory {
  id: number;
  parent_id: number;
  name: string;
  is_active: boolean;
  position: number;
  level: number;
  product_count: number;
  children_data: MagentoCategory[];
  created_at: string;
  updated_at: string;
}

export interface MagentoOrder {
  entity_id: number;
  increment_id: string;
  state: string;
  status: string;
  created_at: string;
  updated_at: string;
  grand_total: number;
  base_grand_total: number;
  subtotal: number;
  total_qty_ordered: number;
  customer_id?: number;
  customer_email: string;
  customer_firstname: string;
  customer_lastname: string;
  items: MagentoOrderItem[];
}

export interface MagentoOrderItem {
  item_id: number;
  order_id: number;
  product_id: number;
  product_type: string;
  sku: string;
  name: string;
  qty_ordered: number;
  price: number;
  base_price: number;
  row_total: number;
  base_row_total: number;
}

export interface MagentoCustomer {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  created_at: string;
  updated_at: string;
  group_id: number;
  default_billing?: string;
  default_shipping?: string;
  custom_attributes?: Array<{
    attribute_code: string;
    value: any;
  }>;
}

export class MagentoClient {
  private client: AxiosInstance;
  private rateLimitDelay: number;

  constructor() {
    this.client = axios.create({
      baseURL: `${CONFIG.MAGENTO_BASE_URL}/rest/V1`,
      headers: {
        'Authorization': `Bearer ${CONFIG.MAGENTO_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });

    this.rateLimitDelay = 1000 / CONFIG.RATE_LIMIT; // Convert to milliseconds between requests
  }

  private async delay(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, this.rateLimitDelay));
  }

  private async makeRequest<T>(endpoint: string, params?: any): Promise<T> {
    await this.delay();
    
    console.log(`🔍 Making request to: ${endpoint}`);
    console.log(`📝 Input params:`, JSON.stringify(params, null, 2));
    
    try {
      // Flatten searchCriteria parameters for Magento API
      let flatParams: any = {};
      if (params && params.searchCriteria) {
        console.log(`🔧 Processing searchCriteria:`, JSON.stringify(params.searchCriteria, null, 2));
        const criteria = params.searchCriteria;
        Object.keys(criteria).forEach(key => {
          if (key === 'filter_groups' && Array.isArray(criteria[key])) {
            criteria[key].forEach((group: any, groupIndex: number) => {
              if (group.filters && Array.isArray(group.filters)) {
                group.filters.forEach((filter: any, filterIndex: number) => {
                  flatParams[`searchCriteria[filter_groups][${groupIndex}][filters][${filterIndex}][field]`] = filter.field;
                  flatParams[`searchCriteria[filter_groups][${groupIndex}][filters][${filterIndex}][value]`] = filter.value;
                  flatParams[`searchCriteria[filter_groups][${groupIndex}][filters][${filterIndex}][condition_type]`] = filter.condition_type || 'eq';
                });
              }
            });
          } else {
            flatParams[`searchCriteria[${key}]`] = criteria[key];
          }
        });
      } else if (params) {
        flatParams = params;
      }

      console.log(`📤 Final flatParams:`, JSON.stringify(flatParams, null, 2));

      const requestConfig = Object.keys(flatParams).length > 0 ? {
        params: flatParams,
        paramsSerializer: (params: any) => {
          // Custom serializer to handle Magento's search criteria format
          const searchParams = new URLSearchParams();
          Object.keys(params).forEach(key => {
            searchParams.append(key, params[key]);
          });
          const queryString = searchParams.toString();
          console.log(`🌐 Generated query string: ${queryString}`);
          return queryString;
        }
      } : {};

      console.log(`🚀 Making GET request to: ${CONFIG.MAGENTO_BASE_URL}/rest/V1${endpoint}`);
      
      const response: AxiosResponse<T> = await this.client.get(endpoint, requestConfig);
      
      console.log(`✅ Request successful, response status: ${response.status}`);
      console.log(`📊 Response data keys:`, Object.keys(response.data || {}));
      
      return response.data;
    } catch (error: any) {
      console.error(`❌ Error making request to ${endpoint}:`);
      console.error(`   Status: ${error.response?.status}`);
      console.error(`   Status Text: ${error.response?.statusText}`);
      console.error(`   Response Data:`, error.response?.data);
      console.error(`   Request URL: ${error.config?.url}`);
      console.error(`   Request Params:`, error.config?.params);
      throw error;
    }
  }

  // Catalog methods
  async getProducts(searchCriteria?: any): Promise<{ items: MagentoProduct[]; total_count: number }> {
    const params = searchCriteria ? { searchCriteria } : undefined;
    return this.makeRequest('/products', params);
  }

  async getProductById(id: number): Promise<MagentoProduct> {
    return this.makeRequest(`/products/${id}`);
  }

  async getCategories(): Promise<MagentoCategory> {
    return this.makeRequest('/categories');
  }

  async getCategoryById(id: number): Promise<MagentoCategory> {
    return this.makeRequest(`/categories/${id}`);
  }

  // Sales methods
  async getOrders(searchCriteria?: any): Promise<{ items: MagentoOrder[]; total_count: number }> {
    const params = searchCriteria ? { searchCriteria } : undefined;
    return this.makeRequest('/orders', params);
  }

  async getOrderById(id: number): Promise<MagentoOrder> {
    return this.makeRequest(`/orders/${id}`);
  }

  // Customer methods
  async getCustomers(searchCriteria?: any): Promise<{ items: MagentoCustomer[]; total_count: number }> {
    const params = searchCriteria ? { searchCriteria } : undefined;
    return this.makeRequest('/customers/search', params);
  }

  async getCustomerById(id: number): Promise<MagentoCustomer> {
    return this.makeRequest(`/customers/${id}`);
  }

  // Utility methods for building search criteria
  buildSearchCriteria(filters: Array<{ field: string; value: any; condition_type?: string }>, 
                     pageSize?: number, 
                     currentPage?: number,
                     sortOrders?: Array<{ field: string; direction: 'ASC' | 'DESC' }>): any {
    const criteria: any = {};
    
    if (filters.length > 0) {
      criteria.filter_groups = filters.map((filter, index) => ({
        filters: [{
          field: filter.field,
          value: filter.value,
          condition_type: filter.condition_type || 'eq'
        }]
      }));
    }

    if (pageSize) criteria.page_size = pageSize;
    if (currentPage) criteria.current_page = currentPage;
    if (sortOrders) criteria.sort_orders = sortOrders;

    // Always return criteria object (Magento requires it)
    return criteria;
  }
}
