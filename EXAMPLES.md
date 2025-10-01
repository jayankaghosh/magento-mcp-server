# Example Queries and Use Cases

This document shows real-world examples of questions you can ask ChatGPT once the Magento MCP server is connected.

## 📦 Catalog Management

### Product Quality Control
**Q: "How many products are there without any images?"**
- Server uses: `analyze_products` with `metrics: ['without_images']`
- Helps identify products that need images for better conversion

**Q: "Show me all disabled products that were created in the last 30 days"**
- Server uses: `get_all_products` with status and date filters
- Useful for reviewing recently added products that aren't live

**Q: "What's the price distribution of my simple products?"**
- Server uses: `analyze_products` with `groupBy: 'type_id'` and `metrics: ['price_range']`
- Helps with pricing strategy analysis

### Category Optimization
**Q: "Which categories have fewer than 10 products?"**
- Server uses: `analyze_categories` with `metrics: ['low_product_categories']`
- Identifies categories that might need more products or consolidation

**Q: "Show me the category hierarchy with product counts"**
- Server uses: `get_all_categories`
- Provides overview of catalog structure

## 💰 Sales Analytics

### Revenue Analysis
**Q: "What's my average order value for the last 3 months?"**
- Server uses: `analyze_orders` with date filters
- Key metric for business performance

**Q: "Which day of the week generates the most revenue?"**
- Server uses: `analyze_orders` with `groupBy: 'created_at'` and `groupByTimeUnit: 'day'`
- Helps optimize marketing campaigns and staffing

**Q: "Show me monthly sales trends for 2024"**
- Server uses: `analyze_orders` with `groupByTimeUnit: 'month'` and year filter
- Identifies seasonal patterns and growth trends

### Product Performance
**Q: "What are my top 10 best-selling products by quantity this year?"**
- Server uses: `analyze_product_sales` with `sortBy: 'quantity'` and `limit: 10`
- Identifies star products for inventory planning

**Q: "Which products generate the most revenue but sell in low quantities?"**
- Server uses: `analyze_product_sales` with `sortBy: 'revenue'`
- Finds high-value, low-volume products

**Q: "Show me products that were popular in July and August"**
- Server uses: `analyze_product_sales` with date filters for summer months
- Seasonal analysis for next year's planning

### Order Patterns
**Q: "What's the distribution of order values? How many orders are under $50?"**
- Server uses: `analyze_orders` with `metrics: ['order_value_distribution']`
- Helps set free shipping thresholds and pricing strategies

**Q: "How many orders do we get on average per day?"**
- Server uses: `analyze_orders` with `groupByTimeUnit: 'day'`
- Operational planning metric

## 👥 Customer Intelligence

### Customer Segmentation
**Q: "Who are my most valuable customers with lifetime value over $1000?"**
- Server uses: `find_target_customers` with `minLifetimeValue: 1000`
- Identifies VIP customers for special treatment

**Q: "Show me customers who haven't ordered in the last 6 months"**
- Server uses: `find_target_customers` with `daysSinceLastOrder: {min: 180}`
- Win-back campaign targeting

**Q: "Which customers should I call to thank for their loyalty?"**
- Server uses: `analyze_customer_behavior` and `find_target_customers` with high order frequency
- Relationship building opportunities

### Fraud Detection
**Q: "How many customers have suspicious email patterns that might indicate fraud?"**
- Server uses: `analyze_customers` with `metrics: ['email_patterns']`
- Risk management and fraud prevention

**Q: "Show me customers with emails containing 'test' or 'fake'"**
- Server uses: `find_target_customers` with `emailPatterns: ['test', 'fake']`
- Identifies potentially fake accounts

### Customer Behavior
**Q: "What percentage of my customers are one-time buyers vs repeat customers?"**
- Server uses: `analyze_customer_behavior` with `metrics: ['customer_frequency']`
- Customer retention analysis

**Q: "Which customers are at high risk of churning?"**
- Server uses: `find_target_customers` with `riskScore: {min: 70}`
- Proactive retention efforts

## 🎯 Marketing & Business Intelligence

### Campaign Planning
**Q: "Find customers who bought electronics in the last year but haven't purchased recently"**
- Server uses: `find_target_customers` with category and recency filters
- Targeted email campaigns

**Q: "Show me new customers who registered this month"**
- Server uses: `analyze_customers` with date filters and `groupByTimeUnit: 'month'`
- Welcome campaign targeting

### Inventory Management
**Q: "Which products haven't sold at all in the last 6 months?"**
- Server uses: `analyze_product_sales` with date filters and zero quantity filter
- Dead stock identification

**Q: "What's the average number of products per order?"**
- Server uses: `analyze_orders` with `metrics: ['product_performance']`
- Cross-selling opportunity analysis

### Competitive Analysis
**Q: "How does my average order value compare month-over-month?"**
- Server uses: `analyze_orders` with monthly grouping
- Performance tracking over time

**Q: "What's my customer acquisition trend over the past year?"**
- Server uses: `analyze_customers` with `metrics: ['registration_trends']`
- Growth analysis

## 🔍 Advanced Analytics

### Complex Queries
**Q: "Show me high-value customers (>$500 lifetime) who haven't ordered in 3-6 months - these are prime candidates for a win-back campaign"**
- Server uses: `find_target_customers` with multiple criteria
- Sophisticated customer targeting

**Q: "Analyze my product catalog: how many products in each category, average prices, and which categories have the most products without images"**
- Server uses: multiple tool calls for comprehensive analysis
- Complete catalog health check

**Q: "Give me a complete customer health report: segments by value, churn risk distribution, and email quality analysis"**
- Server uses: `analyze_customer_behavior` and `analyze_customers` with multiple metrics
- Executive dashboard insights

## 📊 Reporting Examples

### Daily Operations
- "How many orders came in yesterday?"
- "What was yesterday's revenue?"
- "Any new customer registrations today?"

### Weekly Reviews
- "How did this week compare to last week in sales?"
- "Which products were top sellers this week?"
- "Any customers place unusually large orders?"

### Monthly Analysis
- "Monthly revenue report for the last 6 months"
- "Customer acquisition and retention metrics for this month"
- "Product performance ranking for the month"

### Quarterly Business Reviews
- "Quarter-over-quarter growth analysis"
- "Customer lifetime value trends"
- "Product category performance comparison"

## 💡 Pro Tips

1. **Be Specific with Time Ranges**: Instead of "recently", use "in the last 30 days"
2. **Combine Criteria**: "High-value customers who are at risk of churning"
3. **Ask Follow-up Questions**: After getting results, ask "Why might this be happening?"
4. **Request Actionable Insights**: "What should I do about these findings?"
5. **Compare Time Periods**: "How does this month compare to the same month last year?"

## 🚀 Getting Started

Start with simple questions and gradually move to more complex analysis:

1. **Basic Counts**: "How many products/orders/customers do I have?"
2. **Simple Analysis**: "What's my average order value?"
3. **Segmentation**: "Show me my top customers"
4. **Complex Insights**: "Find customers likely to churn and suggest retention strategies"

The beauty of this dynamic system is that you're not limited to predefined reports - ask any question about your data and get insights!
