#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { MagentoClient } from './magento-client.js';
import { CatalogTools } from './tools/catalog-tools.js';
import { SalesTools } from './tools/sales-tools.js';
import { CustomerTools } from './tools/customer-tools.js';
import { CONFIG } from './config.js';

class MagentoMCPServer {
  private server: Server;
  private magentoClient: MagentoClient;
  private catalogTools: CatalogTools;
  private salesTools: SalesTools;
  private customerTools: CustomerTools;

  constructor() {
    this.server = new Server(
      {
        name: 'magento-mcp-server',
        version: '1.0.0',
        capabilities: {
          tools: {},
        },
      }
    );

    this.magentoClient = new MagentoClient();
    this.catalogTools = new CatalogTools(this.magentoClient);
    this.salesTools = new SalesTools(this.magentoClient);
    this.customerTools = new CustomerTools(this.magentoClient);

    this.setupToolHandlers();
  }

  private async getToolsList() {
    return [
      // Catalog Tools
      {
        name: 'get_all_products',
        description: 'Get all products with optional filtering. Use this to retrieve product data that ChatGPT can analyze for any product-related questions.',
        inputSchema: {
          type: 'object',
          properties: {
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string', description: 'Field to filter by (e.g., status, type_id, price)' },
                  value: { description: 'Value to filter for' },
                  condition_type: { type: 'string', enum: ['eq', 'neq', 'gt', 'gteq', 'lt', 'lteq', 'like'], default: 'eq' }
                },
                required: ['field', 'value']
              },
              description: 'Optional filters to apply'
            },
            pageSize: { type: 'number', description: 'Number of products per page' },
            currentPage: { type: 'number', description: 'Current page number' }
          }
        }
      },
      {
        name: 'get_all_categories',
        description: 'Get all categories with hierarchy. Use this to retrieve category data that ChatGPT can analyze for any category-related questions.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'get_all_orders',
        description: 'Get all orders with optional filtering. Use this to retrieve order data that ChatGPT can analyze for any sales-related questions.',
        inputSchema: {
          type: 'object',
          properties: {
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string', description: 'Field to filter by (e.g., status, created_at, customer_id)' },
                  value: { description: 'Value to filter for' },
                  condition_type: { type: 'string', enum: ['eq', 'neq', 'gt', 'gteq', 'lt', 'lteq', 'like'] }
                }
              }
            },
            pageSize: { type: 'number' },
            currentPage: { type: 'number' }
          }
        }
      },
      {
        name: 'get_all_customers',
        description: 'Get all customers with optional filtering. Use this to retrieve customer data that ChatGPT can analyze for any customer-related questions.',
        inputSchema: {
          type: 'object',
          properties: {
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string' },
                  value: {},
                  condition_type: { type: 'string' }
                }
              }
            },
            pageSize: { type: 'number' },
            currentPage: { type: 'number' }
          }
        }
      },
      {
        name: 'search',
        description: 'Search across products, orders, customers, and categories in the Magento store. Returns a list of relevant search results.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { 
              type: 'string', 
              description: 'Search query string (e.g., "products under $50", "processing orders", "customers with gmail")' 
            }
          },
          required: ['query']
        }
      },
      {
        name: 'fetch',
        description: 'Fetch the full contents of a specific document or item by its unique identifier.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { 
              type: 'string', 
              description: 'Unique identifier for the document or item to fetch' 
            }
          },
          required: ['id']
        }
      }
    ];
  }

  private async handleToolCall(params: any) {
    const { name, arguments: args } = params;

    try {
      switch (name) {
        case 'get_all_products':
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  await this.catalogTools.getAllProducts(
                    args?.filters,
                    args?.pageSize,
                    args?.currentPage
                  ),
                  null,
                  2
                )
              }
            ]
          };

        case 'get_all_categories':
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  await this.catalogTools.getAllCategories(),
                  null,
                  2
                )
              }
            ]
          };

        case 'get_all_orders':
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  await this.salesTools.getAllOrders(
                    args?.filters,
                    args?.pageSize,
                    args?.currentPage
                  ),
                  null,
                  2
                )
              }
            ]
          };

        case 'get_all_customers':
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  await this.customerTools.getAllCustomers(
                    args?.filters,
                    args?.pageSize,
                    args?.currentPage
                  ),
                  null,
                  2
                )
              }
            ]
          };

        case 'search':
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  await this.handleSearch(args?.query),
                  null,
                  2
                )
              }
            ]
          };

        case 'fetch':
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  await this.handleFetch(args?.id),
                  null,
                  2
                )
              }
            ]
          };

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error executing ${name}: ${error instanceof Error ? error.message : String(error)}`
          }
        ],
        isError: true
      };
    }
  }

  private async handleSearch(query: string) {
    console.log(`🔍 Search request for query: ${query}`);
    
    try {
      const results: Array<{id: string, title: string, url: string}> = [];
      
      // Parse query to determine what to search for
      const lowerQuery = query.toLowerCase();
      
      // Search products
      if (lowerQuery.includes('product') || lowerQuery.includes('$') || lowerQuery.includes('price')) {
        const filters = this.parseProductQuery(query);
        const productResults = await this.catalogTools.getAllProducts(filters, 10, 1);
        
        productResults.items.forEach(product => {
          results.push({
            id: `product-${product.id}`,
            title: `${product.name} - $${product.price}`,
            url: `magento://products/${product.id}`
          });
        });
      }
      
      // Search orders
      if (lowerQuery.includes('order') || lowerQuery.includes('processing') || lowerQuery.includes('pending') || lowerQuery.includes('complete')) {
        const filters = this.parseOrderQuery(query);
        const orderResults = await this.salesTools.getAllOrders(filters, 10, 1);
        
        orderResults.items.forEach(order => {
          results.push({
            id: `order-${order.entity_id}`,
            title: `Order #${order.increment_id} - $${order.grand_total} (${order.status})`,
            url: `magento://orders/${order.entity_id}`
          });
        });
      }
      
      // Search customers
      if (lowerQuery.includes('customer') || lowerQuery.includes('@') || lowerQuery.includes('gmail') || lowerQuery.includes('email')) {
        const filters = this.parseCustomerQuery(query);
        const customerResults = await this.customerTools.getAllCustomers(filters, 10, 1);
        
        customerResults.items.forEach(customer => {
          results.push({
            id: `customer-${customer.id}`,
            title: `${customer.firstname} ${customer.lastname} (${customer.email})`,
            url: `magento://customers/${customer.id}`
          });
        });
      }
      
      // Search categories
      if (lowerQuery.includes('categor')) {
        const categoryResults = await this.catalogTools.getAllCategories();
        
        categoryResults.flattened_categories.slice(0, 10).forEach(category => {
          results.push({
            id: `category-${category.id}`,
            title: `${category.name} (Level ${category.level})`,
            url: `magento://categories/${category.id}`
          });
        });
      }
      
      return { results };
    } catch (error) {
      throw new Error(`Search failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async handleFetch(id: string) {
    console.log(`🔍 Fetch request for ID: ${id}`);
    
    try {
      const [resourceType, resourceId] = id.split('-');
      
      switch (resourceType) {
        case 'product':
          return await this.fetchProductById(resourceId);
          
        case 'order':
          return await this.fetchOrderById(resourceId);
          
        case 'customer':
          return await this.fetchCustomerById(resourceId);
          
        case 'category':
          return await this.fetchCategoryById(resourceId);
          
        default:
          throw new Error(`Unknown resource type: ${resourceType}`);
      }
    } catch (error) {
      throw new Error(`Fetch failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async fetchProductById(id: string) {
    const product = await this.magentoClient.getProductById(parseInt(id));
    
    return {
      id: `product-${product.id}`,
      title: product.name,
      text: JSON.stringify(product, null, 2),
      url: `magento://products/${product.id}`,
      metadata: {
        source: 'magento_products',
        price: product.price,
        sku: product.sku,
        status: product.status
      }
    };
  }

  private async fetchOrderById(id: string) {
    const order = await this.magentoClient.getOrderById(parseInt(id));
    
    return {
      id: `order-${order.entity_id}`,
      title: `Order #${order.increment_id}`,
      text: JSON.stringify(order, null, 2),
      url: `magento://orders/${order.entity_id}`,
      metadata: {
        source: 'magento_orders',
        total: order.grand_total,
        status: order.status,
        customer_email: order.customer_email
      }
    };
  }

  private async fetchCustomerById(id: string) {
    const customer = await this.magentoClient.getCustomerById(parseInt(id));
    
    return {
      id: `customer-${customer.id}`,
      title: `${customer.firstname} ${customer.lastname}`,
      text: JSON.stringify(customer, null, 2),
      url: `magento://customers/${customer.id}`,
      metadata: {
        source: 'magento_customers',
        email: customer.email,
        created_at: customer.created_at
      }
    };
  }

  private async fetchCategoryById(id: string) {
    const category = await this.magentoClient.getCategoryById(parseInt(id));
    
    return {
      id: `category-${category.id}`,
      title: category.name,
      text: JSON.stringify(category, null, 2),
      url: `magento://categories/${category.id}`,
      metadata: {
        source: 'magento_categories',
        level: category.level,
        is_active: category.is_active
      }
    };
  }

  private async fetchProducts(query: string, limit: number, page: number) {
    const filters = this.parseProductQuery(query);
    const result = await this.catalogTools.getAllProducts(filters, limit, page);
    
    return {
      resource: 'products',
      query: query,
      total_count: result.total_count,
      page: page,
      limit: limit,
      items: result.items
    };
  }

  private async fetchOrders(query: string, limit: number, page: number) {
    const filters = this.parseOrderQuery(query);
    const result = await this.salesTools.getAllOrders(filters, limit, page);
    
    return {
      resource: 'orders',
      query: query,
      total_count: result.total_count,
      page: page,
      limit: limit,
      items: result.items
    };
  }

  private async fetchCustomers(query: string, limit: number, page: number) {
    const filters = this.parseCustomerQuery(query);
    const result = await this.customerTools.getAllCustomers(filters, limit, page);
    
    return {
      resource: 'customers',
      query: query,
      total_count: result.total_count,
      page: page,
      limit: limit,
      items: result.items
    };
  }

  private async fetchCategories() {
    const result = await this.catalogTools.getAllCategories();
    
    return {
      resource: 'categories',
      total_count: result.total_count,
      items: result.flattened_categories,
      root_category: result.root_category
    };
  }

  private parseProductQuery(query: string): Array<{ field: string; value: any; condition_type?: string }> {
    const filters: Array<{ field: string; value: any; condition_type?: string }> = [];
    
    if (!query) return filters;
    
    const lowerQuery = query.toLowerCase();

    // Parse price filters
    const priceMatch = lowerQuery.match(/(?:under|less than|<)\s*\$?(\d+)/);
    if (priceMatch) {
      filters.push({
        field: 'price',
        value: priceMatch[1],
        condition_type: 'lt'
      });
    }

    const priceOverMatch = lowerQuery.match(/(?:over|more than|greater than|>)\s*\$?(\d+)/);
    if (priceOverMatch) {
      filters.push({
        field: 'price',
        value: priceOverMatch[1],
        condition_type: 'gt'
      });
    }

    // Parse status filters
    if (lowerQuery.includes('enabled') || lowerQuery.includes('active')) {
      filters.push({
        field: 'status',
        value: '1',
        condition_type: 'eq'
      });
    }

    if (lowerQuery.includes('disabled') || lowerQuery.includes('inactive')) {
      filters.push({
        field: 'status',
        value: '2',
        condition_type: 'eq'
      });
    }

    return filters;
  }

  private parseOrderQuery(query: string): Array<{ field: string; value: any; condition_type?: string }> {
    const filters: Array<{ field: string; value: any; condition_type?: string }> = [];
    
    if (!query) return filters;
    
    const lowerQuery = query.toLowerCase();

    // Parse order status filters
    if (lowerQuery.includes('pending')) {
      filters.push({
        field: 'status',
        value: 'pending',
        condition_type: 'eq'
      });
    }

    if (lowerQuery.includes('processing')) {
      filters.push({
        field: 'status',
        value: 'processing',
        condition_type: 'eq'
      });
    }

    if (lowerQuery.includes('complete')) {
      filters.push({
        field: 'status',
        value: 'complete',
        condition_type: 'eq'
      });
    }

    return filters;
  }

  private parseCustomerQuery(query: string): Array<{ field: string; value: any; condition_type?: string }> {
    const filters: Array<{ field: string; value: any; condition_type?: string }> = [];
    
    if (!query) return filters;
    
    const lowerQuery = query.toLowerCase();

    // Parse email domain filters for customers
    const emailMatch = lowerQuery.match(/(\w+\.com|\w+\.org|\w+\.net)/);
    if (emailMatch) {
      filters.push({
        field: 'email',
        value: `%${emailMatch[1]}`,
        condition_type: 'like'
      });
    }

    return filters;
  }

  private async handleStoreSearch(query: string, scope?: string[], limit: number = 20) {
    const results: any = {
      query: query,
      results: {
        products: [],
        orders: [],
        customers: [],
        categories: []
      },
      summary: {
        total_results: 0,
        search_scope: scope || ['products', 'orders', 'customers', 'categories']
      }
    };

    const searchScope = scope || ['products', 'orders', 'customers', 'categories'];
    const searchLimit = Math.min(limit, 100); // Cap at 100 results

    try {
      // Parse the query to extract filters and search terms
      const searchFilters = this.parseSearchQuery(query);

      // Search products
      if (searchScope.includes('products')) {
        try {
          const productResults = await this.catalogTools.getAllProducts(
            searchFilters.productFilters,
            searchLimit,
            1
          );
          results.results.products = productResults.items;
          results.summary.total_results += productResults.items.length;
        } catch (error) {
          console.error('Error searching products:', error);
        }
      }

      // Search orders
      if (searchScope.includes('orders')) {
        try {
          const orderResults = await this.salesTools.getAllOrders(
            searchFilters.orderFilters,
            searchLimit,
            1
          );
          results.results.orders = orderResults.items;
          results.summary.total_results += orderResults.items.length;
        } catch (error) {
          console.error('Error searching orders:', error);
        }
      }

      // Search customers
      if (searchScope.includes('customers')) {
        try {
          const customerResults = await this.customerTools.getAllCustomers(
            searchFilters.customerFilters,
            searchLimit,
            1
          );
          results.results.customers = customerResults.items;
          results.summary.total_results += customerResults.items.length;
        } catch (error) {
          console.error('Error searching customers:', error);
        }
      }

      // Search categories
      if (searchScope.includes('categories')) {
        try {
          const categoryResults = await this.catalogTools.getAllCategories();
          results.results.categories = [categoryResults.root_category];
          results.summary.total_results += 1;
        } catch (error) {
          console.error('Error searching categories:', error);
        }
      }

      return results;
    } catch (error) {
      throw new Error(`Search failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private parseSearchQuery(query: string) {
    const productFilters: Array<{ field: string; value: any; condition_type?: string }> = [];
    const orderFilters: Array<{ field: string; value: any; condition_type?: string }> = [];
    const customerFilters: Array<{ field: string; value: any; condition_type?: string }> = [];

    const lowerQuery = query.toLowerCase();

    // Parse price filters
    const priceMatch = lowerQuery.match(/(?:under|less than|<)\s*\$?(\d+)/);
    if (priceMatch) {
      productFilters.push({
        field: 'price',
        value: priceMatch[1],
        condition_type: 'lt'
      });
    }

    const priceOverMatch = lowerQuery.match(/(?:over|more than|greater than|>)\s*\$?(\d+)/);
    if (priceOverMatch) {
      productFilters.push({
        field: 'price',
        value: priceOverMatch[1],
        condition_type: 'gt'
      });
    }

    // Parse status filters
    if (lowerQuery.includes('enabled') || lowerQuery.includes('active')) {
      productFilters.push({
        field: 'status',
        value: '1',
        condition_type: 'eq'
      });
    }

    if (lowerQuery.includes('disabled') || lowerQuery.includes('inactive')) {
      productFilters.push({
        field: 'status',
        value: '2',
        condition_type: 'eq'
      });
    }

    // Parse order status filters
    if (lowerQuery.includes('pending')) {
      orderFilters.push({
        field: 'status',
        value: 'pending',
        condition_type: 'eq'
      });
    }

    if (lowerQuery.includes('processing')) {
      orderFilters.push({
        field: 'status',
        value: 'processing',
        condition_type: 'eq'
      });
    }

    if (lowerQuery.includes('complete')) {
      orderFilters.push({
        field: 'status',
        value: 'complete',
        condition_type: 'eq'
      });
    }

    // Parse email domain filters for customers
    const emailMatch = lowerQuery.match(/(\w+\.com|\w+\.org|\w+\.net)/);
    if (emailMatch) {
      customerFilters.push({
        field: 'email',
        value: `%${emailMatch[1]}`,
        condition_type: 'like'
      });
    }

    return {
      productFilters,
      orderFilters,
      customerFilters
    };
  }

  private setupToolHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          // Catalog Tools
          {
            name: 'get_all_products',
            description: 'Get all products with optional filtering. Use this to retrieve product data that ChatGPT can analyze for any product-related questions.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string', description: 'Field to filter by (e.g., status, type_id, price)' },
                      value: { description: 'Value to filter for' },
                      condition_type: { type: 'string', enum: ['eq', 'neq', 'gt', 'gteq', 'lt', 'lteq', 'like'], default: 'eq' }
                    },
                    required: ['field', 'value']
                  },
                  description: 'Optional filters to apply'
                },
                pageSize: { type: 'number', description: 'Number of products per page' },
                currentPage: { type: 'number', description: 'Current page number' }
              }
            }
          },
          {
            name: 'get_all_categories',
            description: 'Get all categories with hierarchy. Use this to retrieve category data that ChatGPT can analyze for any category-related questions.',
            inputSchema: {
              type: 'object',
              properties: {}
            }
          },
          {
            name: 'analyze_products',
            description: 'Analyze products with custom filtering, grouping, and metrics. Perfect for complex product analysis questions.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string', enum: ['eq', 'neq', 'gt', 'gteq', 'lt', 'lteq', 'like'] }
                    }
                  }
                },
                groupBy: { type: 'string', description: 'Field to group by (e.g., type_id, status)' },
                metrics: { 
                  type: 'array', 
                  items: { type: 'string', enum: ['avg_price', 'price_range', 'without_images'] },
                  description: 'Metrics to calculate'
                },
                includeDetails: { type: 'boolean', description: 'Include full product details' }
              }
            }
          },
          {
            name: 'analyze_categories',
            description: 'Analyze categories with custom filtering, grouping, and metrics. Perfect for category analysis questions.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string' }
                    }
                  }
                },
                groupBy: { type: 'string', description: 'Field to group by (e.g., level, is_active)' },
                metrics: { 
                  type: 'array', 
                  items: { type: 'string', enum: ['avg_product_count', 'empty_categories', 'low_product_categories'] }
                }
              }
            }
          },

          // Sales Tools
          {
            name: 'get_all_orders',
            description: 'Get all orders with optional filtering. Use this to retrieve order data that ChatGPT can analyze for any sales-related questions.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string', description: 'Field to filter by (e.g., status, created_at, customer_id)' },
                      value: { description: 'Value to filter for' },
                      condition_type: { type: 'string', enum: ['eq', 'neq', 'gt', 'gteq', 'lt', 'lteq', 'like'] }
                    }
                  }
                },
                pageSize: { type: 'number' },
                currentPage: { type: 'number' }
              }
            }
          },
          {
            name: 'analyze_orders',
            description: 'Analyze orders with custom filtering, grouping, and metrics. Perfect for complex sales analysis questions like average order value, sales by day of week, etc.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string' }
                    }
                  }
                },
                groupBy: { type: 'string', description: 'Field to group by (e.g., status, customer_id, created_at)' },
                groupByTimeUnit: { type: 'string', enum: ['day', 'week', 'month', 'year'], description: 'Time unit for date grouping' },
                metrics: { 
                  type: 'array', 
                  items: { type: 'string', enum: ['order_value_distribution', 'customer_frequency', 'product_performance', 'time_patterns'] }
                },
                includeDetails: { type: 'boolean' },
                sortBy: { type: 'string', description: 'Field to sort by' },
                sortDirection: { type: 'string', enum: ['ASC', 'DESC'] },
                limit: { type: 'number', description: 'Limit number of results' }
              }
            }
          },
          {
            name: 'analyze_product_sales',
            description: 'Analyze product sales performance. Perfect for questions about top-selling products, product revenue, etc.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string' }
                    }
                  }
                },
                sortBy: { type: 'string', enum: ['quantity', 'revenue', 'orders'], description: 'Sort products by' },
                limit: { type: 'number', description: 'Limit number of products returned' }
              }
            }
          },

          // Customer Tools
          {
            name: 'get_all_customers',
            description: 'Get all customers with optional filtering. Use this to retrieve customer data that ChatGPT can analyze for any customer-related questions.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string' }
                    }
                  }
                },
                pageSize: { type: 'number' },
                currentPage: { type: 'number' }
              }
            }
          },
          {
            name: 'analyze_customers',
            description: 'Analyze customers with custom filtering, grouping, and metrics. Perfect for customer analysis questions.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string' }
                    }
                  }
                },
                groupBy: { type: 'string' },
                groupByTimeUnit: { type: 'string', enum: ['day', 'week', 'month', 'year'] },
                metrics: { 
                  type: 'array', 
                  items: { type: 'string', enum: ['email_patterns', 'registration_trends', 'customer_value_segments', 'geographic_distribution'] }
                },
                includeDetails: { type: 'boolean' },
                includeOrderData: { type: 'boolean' }
              }
            }
          },
          {
            name: 'analyze_customer_behavior',
            description: 'Analyze customer behavior and value segments. Perfect for questions about customer lifetime value, loyalty, churn risk, etc.',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      value: {},
                      condition_type: { type: 'string' }
                    }
                  }
                },
                segmentBy: { type: 'string', enum: ['value', 'frequency', 'recency'] },
                metrics: { 
                  type: 'array', 
                  items: { type: 'string', enum: ['lifetime_value', 'order_frequency', 'avg_order_value', 'churn_risk'] }
                }
              }
            }
          },
          {
            name: 'find_target_customers',
            description: 'Find customers matching specific criteria for targeted marketing or outreach. Perfect for questions about valuable customers, at-risk customers, etc.',
            inputSchema: {
              type: 'object',
              properties: {
                minLifetimeValue: { type: 'number' },
                maxLifetimeValue: { type: 'number' },
                minOrders: { type: 'number' },
                maxOrders: { type: 'number' },
                daysSinceLastOrder: {
                  type: 'object',
                  properties: {
                    min: { type: 'number' },
                    max: { type: 'number' }
                  }
                },
                emailPatterns: { type: 'array', items: { type: 'string' } },
                excludeEmailPatterns: { type: 'array', items: { type: 'string' } },
                riskScore: {
                  type: 'object',
                  properties: {
                    min: { type: 'number' },
                    max: { type: 'number' }
                  }
                }
              }
            }
          },
          {
            name: 'search_store',
            description: 'Search across products, orders, customers, and categories using natural language queries. This is the main search function that ChatGPT should use for any store-related questions.',
            inputSchema: {
              type: 'object',
              properties: {
                query: { 
                  type: 'string', 
                  description: 'Natural language search query (e.g., "products under $50", "orders from last month", "customers from California")' 
                },
                scope: { 
                  type: 'array', 
                  items: { type: 'string', enum: ['products', 'orders', 'customers', 'categories'] },
                  description: 'Which data types to search in. If not specified, searches all types.'
                },
                limit: { 
                  type: 'number', 
                  description: 'Maximum number of results to return (default: 20)' 
                }
              },
              required: ['query']
            }
          }
        ] as Tool[]
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          // Catalog Tools
          case 'get_all_products':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.catalogTools.getAllProducts(
                      (args as any)?.filters,
                      (args as any)?.pageSize,
                      (args as any)?.currentPage
                    ),
                    null,
                    2
                  )
                }
              ]
            };

          case 'get_all_categories':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.catalogTools.getAllCategories(),
                    null,
                    2
                  )
                }
              ]
            };

          case 'analyze_products':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.catalogTools.analyzeProducts((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          case 'analyze_categories':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.catalogTools.analyzeCategories((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          // Sales Tools
          case 'get_all_orders':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.salesTools.getAllOrders(
                      (args as any)?.filters,
                      (args as any)?.pageSize,
                      (args as any)?.currentPage
                    ),
                    null,
                    2
                  )
                }
              ]
            };

          case 'analyze_orders':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.salesTools.analyzeOrders((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          case 'analyze_product_sales':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.salesTools.analyzeProductSales((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          // Customer Tools
          case 'get_all_customers':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.customerTools.getAllCustomers(
                      (args as any)?.filters,
                      (args as any)?.pageSize,
                      (args as any)?.currentPage
                    ),
                    null,
                    2
                  )
                }
              ]
            };

          case 'analyze_customers':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.customerTools.analyzeCustomers((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          case 'analyze_customer_behavior':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.customerTools.analyzeCustomerBehavior((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          case 'find_target_customers':
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    await this.customerTools.findTargetCustomers((args as any) || {}),
                    null,
                    2
                  )
                }
              ]
            };

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error executing ${name}: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    });
  }

  async run() {
    const app = express();
    
    // Enable CORS for all routes
    app.use(cors({
      origin: true, // Allow all origins for development
      credentials: true
    }));
    
    // Parse JSON bodies
    app.use(express.json());
    
    // Health check endpoint
    app.get('/health', (req: Request, res: Response) => {
      res.json({ 
        status: 'healthy', 
        service: 'magento-mcp-server',
        version: '1.0.0',
        timestamp: new Date().toISOString()
      });
    });
    
    // MCP SSE endpoint (for SSE clients)
    app.get('/mcp', async (req: Request, res: Response) => {
      console.log('MCP SSE connection attempt from:', req.ip);
      
      // Set SSE headers
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Cache-Control, Accept');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      
      // Send status code
      res.status(200);

      try {
        const transport = new SSEServerTransport('/mcp', res);
        await this.server.connect(transport);
        console.log('✅ MCP SSE client connected successfully');

        // Handle client disconnect
        req.on('close', () => {
          console.log('MCP SSE client disconnected');
        });

        req.on('error', (error) => {
          console.error('MCP SSE request error:', error);
        });

      } catch (error) {
        console.error('❌ Error connecting MCP SSE transport:', error);
        if (!res.headersSent) {
          res.status(500).json({ 
            error: 'Failed to connect MCP transport', 
            details: error instanceof Error ? error.message : String(error) 
          });
        }
      }
    });

    // MCP POST endpoint (for HTTP clients like Windsurf)
    app.post('/mcp', async (req: Request, res: Response) => {
      console.log('MCP POST request from:', req.ip);
      
      try {
        const message = req.body;
        console.log('Received MCP message:', JSON.stringify(message, null, 2));
        
        // Handle different MCP methods
        switch (message.method) {
          case 'initialize':
            res.json({
              jsonrpc: "2.0",
              id: message.id,
              result: {
                protocolVersion: "2024-11-05",
                capabilities: {
                  tools: {}
                },
                serverInfo: {
                  name: "magento-mcp-server",
                  version: "1.0.0"
                }
              }
            });
            break;

          case 'tools/list':
            const tools = await this.getToolsList();
            res.json({
              jsonrpc: "2.0",
              id: message.id,
              result: {
                tools: tools
              }
            });
            break;

          case 'tools/call':
            const toolResult = await this.handleToolCall(message.params);
            res.json({
              jsonrpc: "2.0",
              id: message.id,
              result: toolResult
            });
            break;

          default:
            res.json({
              jsonrpc: "2.0",
              id: message.id,
              error: {
                code: -32601,
                message: `Method not found: ${message.method}`
              }
            });
        }
      } catch (error) {
        console.error('❌ Error handling MCP POST:', error);
        res.status(200).json({
          jsonrpc: "2.0",
          id: req.body?.id || null,
          error: {
            code: -32603,
            message: "Internal error",
            data: error instanceof Error ? error.message : String(error)
          }
        });
      }
    });

    // Registration endpoint (for clients that need it)
    app.post('/register', (req: Request, res: Response) => {
      console.log('Registration request from:', req.ip);
      
      // Return basic registration response
      res.json({
        success: true,
        message: "Registration successful",
        serverInfo: {
          name: "magento-mcp-server",
          version: "1.0.0",
          capabilities: {
            tools: {}
          }
        }
      });
    });

    // Handle preflight requests
    app.options(['/mcp', '/register'], (req: Request, res: Response) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.header('Access-Control-Allow-Headers', 'Content-Type, Cache-Control, Accept, Authorization');
      res.sendStatus(200);
    });
    
    // Start the HTTP server
    const port = CONFIG.PORT;
    const host = CONFIG.HOST;
    
    app.listen(port, host, () => {
      console.log(`🚀 Magento MCP Server running on http://${host}:${port}`);
      console.log(`📊 Health check: http://${host}:${port}/health`);
      console.log(`🔗 MCP endpoint: http://${host}:${port}/mcp`);
      console.log(`💡 For Windsurf, use: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/mcp`);
    });
  }
}

// Start the server
const server = new MagentoMCPServer();
server.run().catch(console.error);
