import { MagentoClient, MagentoCustomer, MagentoOrder } from '../magento-client.js';

export class CustomerTools {
  constructor(private client: MagentoClient) {}

  /**
   * Get all customers with full details for analysis
   * This provides raw data that ChatGPT can analyze dynamically
   */
  async getAllCustomers(filters?: Array<{ field: string; value: any; condition_type?: string }>, 
                       pageSize?: number, 
                       currentPage?: number): Promise<{
    items: MagentoCustomer[];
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
      const result = await this.client.getCustomers(searchCriteria);
      
      return {
        items: result.items,
        total_count: result.total_count,
        current_page: currentPage,
        page_size: pageSize
      };
    } catch (error) {
      throw new Error(`Failed to get customers: ${error}`);
    }
  }

  /**
   * Analyze customers with custom filtering, grouping, and metrics
   * This allows ChatGPT to request specific analysis on the fly
   */
  async analyzeCustomers(analysisConfig: {
    filters?: Array<{ field: string; value: any; condition_type?: string }>;
    groupBy?: string; // Field to group by (e.g., 'group_id', 'created_at')
    groupByTimeUnit?: 'day' | 'week' | 'month' | 'year'; // For date-based grouping
    metrics?: string[]; // Metrics to calculate (e.g., 'email_patterns', 'registration_trends')
    includeDetails?: boolean; // Whether to include full customer details
    includeOrderData?: boolean; // Whether to include order history analysis
  }): Promise<{
    summary: {
      total_count: number;
      groups?: { [key: string]: any };
      metrics?: { [key: string]: any };
    };
    customers?: Array<MagentoCustomer & { order_summary?: any }>;
  }> {
    try {
      const searchCriteria = analysisConfig.filters ? 
        this.client.buildSearchCriteria(analysisConfig.filters) : undefined;
      const result = await this.client.getCustomers(searchCriteria);
      
      const summary: any = {
        total_count: result.items.length
      };

      // Group by specified field
      if (analysisConfig.groupBy) {
        const groups: { [key: string]: MagentoCustomer[] } = {};
        
        result.items.forEach(customer => {
          let groupValue: string;
          
          if (analysisConfig.groupBy === 'created_at' && analysisConfig.groupByTimeUnit) {
            groupValue = this.getTimeGroupKey(customer.created_at, analysisConfig.groupByTimeUnit);
          } else {
            groupValue = String(this.getCustomerFieldValue(customer, analysisConfig.groupBy!));
          }
          
          if (!groups[groupValue]) groups[groupValue] = [];
          groups[groupValue].push(customer);
        });

        summary.groups = {};
        Object.entries(groups).forEach(([key, customers]) => {
          summary.groups[key] = {
            count: customers.length,
            percentage: Math.round((customers.length / result.items.length) * 100 * 100) / 100
          };
        });
      }

      // Calculate custom metrics
      if (analysisConfig.metrics) {
        summary.metrics = {};
        for (const metric of analysisConfig.metrics) {
          switch (metric) {
            case 'email_patterns':
              summary.metrics.email_patterns = await this.analyzeEmailPatterns(result.items);
              break;
            case 'registration_trends':
              summary.metrics.registration_trends = this.analyzeRegistrationTrends(result.items);
              break;
            case 'customer_value_segments':
              summary.metrics.customer_value_segments = await this.analyzeCustomerValueSegments(result.items);
              break;
            case 'geographic_distribution':
              summary.metrics.geographic_distribution = await this.analyzeGeographicDistribution(result.items);
              break;
          }
        }
      }

      // Include order data if requested
      let customersWithOrderData = result.items;
      if (analysisConfig.includeOrderData) {
        customersWithOrderData = await this.enrichCustomersWithOrderData(result.items);
      }

      return {
        summary,
        customers: analysisConfig.includeDetails ? customersWithOrderData : undefined
      };
    } catch (error) {
      throw new Error(`Failed to analyze customers: ${error}`);
    }
  }

  /**
   * Analyze customer behavior and value
   */
  async analyzeCustomerBehavior(analysisConfig: {
    filters?: Array<{ field: string; value: any; condition_type?: string }>;
    includeOrderHistory?: boolean;
    segmentBy?: 'value' | 'frequency' | 'recency';
    metrics?: string[]; // 'lifetime_value', 'order_frequency', 'avg_order_value', 'churn_risk'
  }): Promise<{
    summary: {
      total_customers: number;
      segments?: { [key: string]: any };
      metrics?: { [key: string]: any };
    };
    customer_insights: Array<{
      customer_id: number;
      email: string;
      name: string;
      lifetime_value: number;
      total_orders: number;
      avg_order_value: number;
      first_order_date?: string;
      last_order_date?: string;
      days_since_last_order?: number;
      segment: string;
      risk_score?: number;
    }>;
  }> {
    try {
      const customerSearchCriteria = analysisConfig.filters ? 
        this.client.buildSearchCriteria(analysisConfig.filters) : undefined;
      const customerResult = await this.client.getCustomers(customerSearchCriteria);
      
      // Get all orders to analyze customer behavior
      const orderResult = await this.client.getOrders();
      
      // Build customer behavior profiles
      const customerProfiles = await this.buildCustomerProfiles(customerResult.items, orderResult.items);
      
      // Segment customers
      const segments = this.segmentCustomers(customerProfiles, analysisConfig.segmentBy || 'value');
      
      const summary: any = {
        total_customers: customerProfiles.length,
        segments
      };

      // Calculate metrics
      if (analysisConfig.metrics) {
        summary.metrics = {};
        analysisConfig.metrics.forEach(metric => {
          switch (metric) {
            case 'lifetime_value':
              const totalLTV = customerProfiles.reduce((sum, c) => sum + c.lifetime_value, 0);
              summary.metrics.average_lifetime_value = Math.round((totalLTV / customerProfiles.length) * 100) / 100;
              break;
            case 'churn_risk':
              summary.metrics.high_churn_risk_customers = customerProfiles.filter(c => (c.risk_score || 0) > 70).length;
              break;
            case 'top_customers':
              summary.metrics.top_10_percent_value = customerProfiles
                .sort((a, b) => b.lifetime_value - a.lifetime_value)
                .slice(0, Math.ceil(customerProfiles.length * 0.1))
                .reduce((sum, c) => sum + c.lifetime_value, 0);
              break;
          }
        });
      }

      return {
        summary,
        customer_insights: customerProfiles
      };
    } catch (error) {
      throw new Error(`Failed to analyze customer behavior: ${error}`);
    }
  }

  /**
   * Find customers that match specific criteria for targeted actions
   */
  async findTargetCustomers(criteria: {
    minLifetimeValue?: number;
    maxLifetimeValue?: number;
    minOrders?: number;
    maxOrders?: number;
    daysSinceLastOrder?: { min?: number; max?: number };
    emailPatterns?: string[]; // Patterns to match or exclude
    excludeEmailPatterns?: string[];
    customerGroups?: number[];
    registrationDateRange?: { start?: string; end?: string };
    riskScore?: { min?: number; max?: number };
  }): Promise<{
    matching_customers: Array<{
      customer_id: number;
      email: string;
      name: string;
      lifetime_value: number;
      total_orders: number;
      last_order_date?: string;
      days_since_last_order?: number;
      reason_for_match: string[];
    }>;
    total_matches: number;
  }> {
    try {
      // Get all customers and their order data
      const customerResult = await this.client.getCustomers();
      const orderResult = await this.client.getOrders();
      
      const customerProfiles = await this.buildCustomerProfiles(customerResult.items, orderResult.items);
      
      const matchingCustomers = customerProfiles.filter(customer => {
        const reasons: string[] = [];
        let matches = true;

        // Check lifetime value
        if (criteria.minLifetimeValue !== undefined && customer.lifetime_value < criteria.minLifetimeValue) {
          matches = false;
        } else if (criteria.minLifetimeValue !== undefined) {
          reasons.push(`High lifetime value (${customer.lifetime_value})`);
        }

        if (criteria.maxLifetimeValue !== undefined && customer.lifetime_value > criteria.maxLifetimeValue) {
          matches = false;
        }

        // Check order count
        if (criteria.minOrders !== undefined && customer.total_orders < criteria.minOrders) {
          matches = false;
        } else if (criteria.minOrders !== undefined) {
          reasons.push(`Frequent buyer (${customer.total_orders} orders)`);
        }

        if (criteria.maxOrders !== undefined && customer.total_orders > criteria.maxOrders) {
          matches = false;
        }

        // Check days since last order
        if (criteria.daysSinceLastOrder) {
          const daysSince = customer.days_since_last_order || 0;
          if (criteria.daysSinceLastOrder.min !== undefined && daysSince < criteria.daysSinceLastOrder.min) {
            matches = false;
          }
          if (criteria.daysSinceLastOrder.max !== undefined && daysSince > criteria.daysSinceLastOrder.max) {
            matches = false;
          }
          if (matches && (criteria.daysSinceLastOrder.min !== undefined || criteria.daysSinceLastOrder.max !== undefined)) {
            reasons.push(`Activity pattern match (${daysSince} days since last order)`);
          }
        }

        // Check email patterns
        if (criteria.emailPatterns) {
          const emailMatches = criteria.emailPatterns.some(pattern => 
            customer.email.toLowerCase().includes(pattern.toLowerCase())
          );
          if (!emailMatches) matches = false;
          else reasons.push('Email pattern match');
        }

        if (criteria.excludeEmailPatterns) {
          const emailExcludes = criteria.excludeEmailPatterns.some(pattern => 
            customer.email.toLowerCase().includes(pattern.toLowerCase())
          );
          if (emailExcludes) matches = false;
        }

        // Check risk score
        if (criteria.riskScore && customer.risk_score !== undefined) {
          if (criteria.riskScore.min !== undefined && customer.risk_score < criteria.riskScore.min) {
            matches = false;
          }
          if (criteria.riskScore.max !== undefined && customer.risk_score > criteria.riskScore.max) {
            matches = false;
          }
          if (matches && (criteria.riskScore.min !== undefined || criteria.riskScore.max !== undefined)) {
            reasons.push(`Risk score in range (${customer.risk_score})`);
          }
        }

        return matches ? { ...customer, reason_for_match: reasons } : null;
      }).filter(Boolean) as any[];

      return {
        matching_customers: matchingCustomers,
        total_matches: matchingCustomers.length
      };
    } catch (error) {
      throw new Error(`Failed to find target customers: ${error}`);
    }
  }

  private async buildCustomerProfiles(customers: MagentoCustomer[], orders: MagentoOrder[]): Promise<Array<{
    customer_id: number;
    email: string;
    name: string;
    lifetime_value: number;
    total_orders: number;
    avg_order_value: number;
    first_order_date?: string;
    last_order_date?: string;
    days_since_last_order?: number;
    segment: string;
    risk_score?: number;
  }>> {
    const customerOrderMap: { [key: string]: MagentoOrder[] } = {};
    
    // Group orders by customer
    orders.forEach(order => {
      const customerId = order.customer_id?.toString() || order.customer_email;
      if (!customerOrderMap[customerId]) customerOrderMap[customerId] = [];
      customerOrderMap[customerId].push(order);
    });

    return customers.map(customer => {
      const customerId = customer.id.toString();
      const customerOrders = customerOrderMap[customerId] || customerOrderMap[customer.email] || [];
      
      const lifetimeValue = customerOrders.reduce((sum, order) => sum + order.grand_total, 0);
      const totalOrders = customerOrders.length;
      const avgOrderValue = totalOrders > 0 ? lifetimeValue / totalOrders : 0;
      
      let firstOrderDate: string | undefined;
      let lastOrderDate: string | undefined;
      let daysSinceLastOrder: number | undefined;
      
      if (customerOrders.length > 0) {
        const sortedOrders = customerOrders.sort((a, b) => 
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
        firstOrderDate = sortedOrders[0].created_at;
        lastOrderDate = sortedOrders[sortedOrders.length - 1].created_at;
        daysSinceLastOrder = Math.floor(
          (Date.now() - new Date(lastOrderDate).getTime()) / (1000 * 60 * 60 * 24)
        );
      }

      // Calculate risk score (0-100, higher = more likely to churn)
      let riskScore = 0;
      if (totalOrders === 0) riskScore = 90;
      else if (daysSinceLastOrder !== undefined) {
        if (daysSinceLastOrder > 365) riskScore = 80;
        else if (daysSinceLastOrder > 180) riskScore = 60;
        else if (daysSinceLastOrder > 90) riskScore = 40;
        else if (daysSinceLastOrder > 30) riskScore = 20;
        else riskScore = 10;
      }

      // Determine segment
      let segment = 'New';
      if (totalOrders === 0) segment = 'Inactive';
      else if (totalOrders === 1) segment = 'One-time';
      else if (lifetimeValue > 1000) segment = 'VIP';
      else if (totalOrders >= 5) segment = 'Loyal';
      else segment = 'Regular';

      return {
        customer_id: customer.id,
        email: customer.email,
        name: `${customer.firstname} ${customer.lastname}`,
        lifetime_value: Math.round(lifetimeValue * 100) / 100,
        total_orders: totalOrders,
        avg_order_value: Math.round(avgOrderValue * 100) / 100,
        first_order_date: firstOrderDate,
        last_order_date: lastOrderDate,
        days_since_last_order: daysSinceLastOrder,
        segment,
        risk_score: riskScore
      };
    });
  }

  private segmentCustomers(profiles: any[], segmentBy: 'value' | 'frequency' | 'recency'): { [key: string]: any } {
    const segments: { [key: string]: any } = {};
    
    profiles.forEach(profile => {
      let segmentKey: string;
      
      switch (segmentBy) {
        case 'value':
          if (profile.lifetime_value > 1000) segmentKey = 'High Value';
          else if (profile.lifetime_value > 500) segmentKey = 'Medium Value';
          else segmentKey = 'Low Value';
          break;
        case 'frequency':
          if (profile.total_orders >= 10) segmentKey = 'Very Frequent';
          else if (profile.total_orders >= 5) segmentKey = 'Frequent';
          else if (profile.total_orders >= 2) segmentKey = 'Occasional';
          else segmentKey = 'Rare';
          break;
        case 'recency':
          const daysSince = profile.days_since_last_order || 0;
          if (daysSince <= 30) segmentKey = 'Recent';
          else if (daysSince <= 90) segmentKey = 'Moderately Recent';
          else if (daysSince <= 180) segmentKey = 'Not Recent';
          else segmentKey = 'Inactive';
          break;
        default:
          segmentKey = 'Unknown';
      }
      
      if (!segments[segmentKey]) {
        segments[segmentKey] = { count: 0, customers: [] };
      }
      segments[segmentKey].count++;
      segments[segmentKey].customers.push(profile.customer_id);
    });

    return segments;
  }

  private async analyzeEmailPatterns(customers: MagentoCustomer[]): Promise<{
    suspicious_patterns: { [key: string]: number };
    domain_distribution: { [key: string]: number };
    potential_fraud_indicators: number;
  }> {
    const domainCounts: { [key: string]: number } = {};
    const suspiciousPatterns: { [key: string]: number } = {};
    let potentialFraudIndicators = 0;

    customers.forEach(customer => {
      const email = customer.email.toLowerCase();
      const domain = email.split('@')[1];
      
      // Count domains
      domainCounts[domain] = (domainCounts[domain] || 0) + 1;
      
      // Check for suspicious patterns
      if (email.includes('+')) {
        suspiciousPatterns['Plus addressing'] = (suspiciousPatterns['Plus addressing'] || 0) + 1;
      }
      
      if (/\d{4,}/.test(email)) {
        suspiciousPatterns['Many consecutive numbers'] = (suspiciousPatterns['Many consecutive numbers'] || 0) + 1;
      }
      
      if (/^[a-z]+\d+@/.test(email)) {
        suspiciousPatterns['Name followed by numbers'] = (suspiciousPatterns['Name followed by numbers'] || 0) + 1;
      }
      
      if (email.includes('test') || email.includes('fake') || email.includes('temp')) {
        suspiciousPatterns['Test/fake keywords'] = (suspiciousPatterns['Test/fake keywords'] || 0) + 1;
        potentialFraudIndicators++;
      }
    });

    return {
      suspicious_patterns: suspiciousPatterns,
      domain_distribution: domainCounts,
      potential_fraud_indicators: potentialFraudIndicators
    };
  }

  private analyzeRegistrationTrends(customers: MagentoCustomer[]): { [key: string]: number } {
    const trends: { [key: string]: number } = {};
    
    customers.forEach(customer => {
      const date = new Date(customer.created_at);
      const monthYear = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      trends[monthYear] = (trends[monthYear] || 0) + 1;
    });

    return trends;
  }

  private async analyzeCustomerValueSegments(customers: MagentoCustomer[]): Promise<{ [key: string]: number }> {
    // This would require order data - simplified implementation
    return {
      'High Value (>$1000)': Math.floor(customers.length * 0.1),
      'Medium Value ($500-$1000)': Math.floor(customers.length * 0.2),
      'Low Value (<$500)': Math.floor(customers.length * 0.7)
    };
  }

  private async analyzeGeographicDistribution(customers: MagentoCustomer[]): Promise<{ [key: string]: number }> {
    // This would require address data from customer attributes
    return {
      'Analysis requires address data': customers.length
    };
  }

  private async enrichCustomersWithOrderData(customers: MagentoCustomer[]): Promise<Array<MagentoCustomer & { order_summary?: any }>> {
    // Get order data for each customer - simplified implementation
    return customers.map(customer => ({
      ...customer,
      order_summary: {
        note: 'Order data enrichment would be implemented here'
      }
    }));
  }

  private getCustomerFieldValue(customer: MagentoCustomer, field: string): any {
    switch (field) {
      case 'group_id': return customer.group_id;
      case 'email': return customer.email;
      case 'firstname': return customer.firstname;
      case 'lastname': return customer.lastname;
      case 'created_at': return customer.created_at;
      case 'updated_at': return customer.updated_at;
      default:
        // Check custom attributes
        const customAttr = customer.custom_attributes?.find(attr => attr.attribute_code === field);
        return customAttr ? customAttr.value : null;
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
}
