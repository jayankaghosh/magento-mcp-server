# Quick Setup Guide

## Prerequisites
- Node.js 18+ installed
- Access to a Magento 2 store with admin privileges
- Basic familiarity with command line

## Step-by-Step Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Create Environment File
```bash
cp .env.example .env
```

### 3. Get Magento Access Token

#### Option A: Using Magento Admin Panel (Recommended)
1. Log into your Magento Admin Panel
2. Go to **System → Extensions → Integrations**
3. Click **Add New Integration**
4. Fill in the form:
   - **Name**: `MCP Server Integration`
   - **Your Password**: [Your admin password]
   - **Resources**: Select **All** (or specific resources you need)
5. Click **Save**
6. Click **Activate** on the new integration
7. Copy the **Access Token** from the popup

#### Option B: Using REST API (Advanced)
```bash
curl -X POST "https://your-store.com/rest/V1/integration/admin/token" \
     -H "Content-Type: application/json" \
     -d '{"username":"your-admin-username","password":"your-admin-password"}'
```

### 4. Configure Environment Variables

Edit your `.env` file:
```env
# Replace with your actual Magento store URL
MAGENTO_BASE_URL=https://your-magento-store.com

# Replace with the access token from step 3
MAGENTO_ACCESS_TOKEN=your_access_token_here

# Optional: Adjust rate limiting (requests per second)
RATE_LIMIT=10
```

### 5. Build the Project
```bash
npm run build
```

### 6. Test the Connection
```bash
npm start
```

If successful, you should see:
```
🚀 Magento MCP Server running on http://0.0.0.0:3000
📊 Health check: http://0.0.0.0:3000/health
🔗 MCP endpoint: http://0.0.0.0:3000/mcp
```

Test the health endpoint:
```bash
curl http://localhost:3000/health
```

## MCP Client Integration

### For Windsurf IDE
1. **Create MCP configuration file**:
   ```bash
   # macOS
   mkdir -p ~/Library/Application\ Support/Windsurf/
   nano ~/Library/Application\ Support/Windsurf/mcp_servers.json
   
   # Linux
   mkdir -p ~/.config/Windsurf/
   nano ~/.config/Windsurf/mcp_servers.json
   ```

2. **Add server configuration**:
   ```json
   {
     "mcpServers": {
       "magento": {
         "url": "http://localhost:3000/mcp",
         "name": "Magento Store Analytics"
       }
     }
   }
   ```

3. **Restart Windsurf** and the MCP server should appear in the MCP panel

### For ChatGPT Desktop App
```json
{
  "name": "Magento Store",
  "url": "http://localhost:3000/mcp"
}
```

### For Claude Desktop App
Add to your `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "magento": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

### For Remote/DigitalOcean Deployment
Replace `localhost` with your server's IP address or domain name.

## Verification

Once connected, try asking:
- "How many products do I have in my store?"
- "What's my total number of orders?"
- "Show me my customer count"

## Troubleshooting

### "Loading MCP servers..." Issue

If Windsurf is stuck at "Loading MCP servers...", try these steps:

1. **Check server is running**:
   ```bash
   curl http://localhost:3000/health
   # Should return: {"status":"healthy",...}
   ```

2. **Test MCP endpoint directly**:
   ```bash
   curl -N -H "Accept: text/event-stream" http://localhost:3000/mcp
   # Should show: event: connected, data: {"status": "connected"}
   ```

3. **Check Windsurf configuration**:
   - Verify `mcp_servers.json` exists in the correct location
   - Ensure JSON syntax is valid
   - Try restarting Windsurf completely

4. **Alternative configuration formats**:
   Try this format if the above doesn't work:
   ```json
   {
     "mcpServers": {
       "magento": {
         "command": "curl",
         "args": ["-N", "-H", "Accept: text/event-stream", "http://localhost:3000/mcp"]
       }
     }
   }
   ```

5. **Check server logs**:
   Look for connection attempts in your server console output

6. **Test with curl**:
   ```bash
   # Install eventsource for testing
   npm install -g eventsource
   
   # Run the test script
   node test-mcp.js
   ```

### Common Issues

**❌ "Configuration validation failed"**
- Check your `.env` file exists and has the correct format
- Verify MAGENTO_BASE_URL includes `https://` and no trailing slash
- Ensure MAGENTO_ACCESS_TOKEN is not empty

**❌ "Failed to get products"**
- Verify your access token has the correct permissions
- Test your token with a direct API call:
  ```bash
  curl -H "Authorization: Bearer YOUR_TOKEN" \
       "https://your-store.com/rest/V1/products?searchCriteria[pageSize]=1"
  ```

**❌ "Connection refused"**
- Check if your Magento store is accessible from your machine
- Verify the URL is correct (try opening it in a browser)
- Ensure your firewall isn't blocking the connection

**❌ "Rate limit exceeded"**
- Increase the `RATE_LIMIT` value in your `.env` file
- Wait a few minutes before trying again

### Getting Help

1. Check the main README.md for detailed documentation
2. Verify your Magento API is working with other tools
3. Test with a simple curl command first
4. Check Magento logs for any server-side errors

## Security Notes

- Never commit your `.env` file to version control
- The access token has admin privileges - keep it secure
- Consider creating a dedicated integration user with limited permissions
- Use HTTPS for your Magento store URL

## Next Steps

Once setup is complete, you can ask natural language questions like:
- "Which products don't have images?"
- "What's my average order value this month?"
- "Show me customers who haven't ordered in 6 months"
- "Which day of the week has the most sales?"

The server will dynamically analyze your data and provide insights!
