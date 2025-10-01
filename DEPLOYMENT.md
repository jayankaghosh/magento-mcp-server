# DigitalOcean Deployment Guide

This guide will help you deploy the Magento MCP Server to a DigitalOcean droplet.

## Prerequisites

- DigitalOcean account
- Basic knowledge of Linux/Ubuntu
- SSH access to your droplet

## Step 1: Create a DigitalOcean Droplet

1. **Create Droplet**:
   - Choose Ubuntu 22.04 LTS
   - Select at least Basic plan ($6/month, 1GB RAM)
   - Choose a datacenter region close to you
   - Add your SSH key
   - Create the droplet

2. **Note your droplet's IP address** from the DigitalOcean dashboard

## Step 2: Connect to Your Droplet

```bash
ssh root@your-droplet-ip
```

## Step 3: Install Node.js and Dependencies

```bash
# Update system packages
apt update && apt upgrade -y

# Install Node.js 18.x
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
apt-get install -y nodejs

# Install PM2 for process management
npm install -g pm2

# Install git
apt install git -y

# Verify installations
node --version
npm --version
```

## Step 4: Deploy Your Application

### Option A: Clone from Repository (if you have one)
```bash
# Clone your repository
git clone https://github.com/your-username/magento-mcp-server.git
cd magento-mcp-server
```

### Option B: Upload Files Manually
```bash
# Create directory
mkdir -p /opt/magento-mcp-server
cd /opt/magento-mcp-server

# Upload your files using scp from your local machine:
# scp -r /path/to/magento-mcp-server/* root@your-droplet-ip:/opt/magento-mcp-server/
```

## Step 5: Install Dependencies and Build

```bash
# Install dependencies
npm install

# Build the project
npm run build
```

## Step 6: Configure Environment

```bash
# Copy environment template
cp .env.example .env

# Edit environment file
nano .env
```

Configure your `.env` file:
```env
# Magento Configuration
MAGENTO_BASE_URL=https://your-magento-store.com
MAGENTO_ACCESS_TOKEN=your_admin_access_token_here

# Server Configuration
PORT=3000
HOST=0.0.0.0

# Optional: Rate limiting (requests per second)
RATE_LIMIT=10
```

## Step 7: Configure Firewall

```bash
# Allow SSH, HTTP, and your app port
ufw allow ssh
ufw allow 80
ufw allow 443
ufw allow 3000
ufw --force enable
```

## Step 8: Start with PM2

```bash
# Create PM2 ecosystem file
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [{
    name: 'magento-mcp-server',
    script: 'dist/index.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production'
    }
  }]
};
EOF

# Start the application
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup
# Follow the instructions shown by the command above
```

## Step 9: Verify Deployment

```bash
# Check if the service is running
pm2 status

# Check logs
pm2 logs magento-mcp-server

# Test the health endpoint
curl http://localhost:3000/health
```

You should see a response like:
```json
{
  "status": "healthy",
  "service": "magento-mcp-server",
  "version": "1.0.0",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```

## Step 10: Optional - Setup Nginx Reverse Proxy

For production, it's recommended to use Nginx as a reverse proxy:

```bash
# Install Nginx
apt install nginx -y

# Create Nginx configuration
cat > /etc/nginx/sites-available/magento-mcp << 'EOF'
server {
    listen 80;
    server_name your-domain.com;  # Replace with your domain or IP

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

# Enable the site
ln -s /etc/nginx/sites-available/magento-mcp /etc/nginx/sites-enabled/
rm /etc/nginx/sites-enabled/default

# Test and restart Nginx
nginx -t
systemctl restart nginx
systemctl enable nginx
```

## Step 11: Optional - Setup SSL with Let's Encrypt

```bash
# Install Certbot
apt install certbot python3-certbot-nginx -y

# Get SSL certificate (replace with your domain)
certbot --nginx -d your-domain.com

# Test auto-renewal
certbot renew --dry-run
```

## Step 12: Configure ChatGPT/Claude

Update your MCP client configuration to use your droplet's IP or domain:

```json
{
  "name": "Magento Store",
  "command": "curl",
  "args": ["-N", "http://your-droplet-ip:3000/mcp"]
}
```

Or if using SSL:
```json
{
  "name": "Magento Store",
  "command": "curl",
  "args": ["-N", "https://your-domain.com/mcp"]
}
```

## Monitoring and Maintenance

### Check Application Status
```bash
pm2 status
pm2 logs magento-mcp-server
```

### Restart Application
```bash
pm2 restart magento-mcp-server
```

### Update Application
```bash
# Pull latest changes (if using git)
git pull

# Rebuild
npm run build

# Restart
pm2 restart magento-mcp-server
```

### Monitor Resources
```bash
# Check system resources
htop

# Check disk usage
df -h

# Check memory usage
free -h
```

## Security Best Practices

1. **Change default SSH port**:
   ```bash
   nano /etc/ssh/sshd_config
   # Change Port 22 to Port 2222
   systemctl restart ssh
   ufw allow 2222
   ufw delete allow ssh
   ```

2. **Disable root login**:
   ```bash
   # Create a new user
   adduser deploy
   usermod -aG sudo deploy
   
   # Disable root login in SSH config
   nano /etc/ssh/sshd_config
   # Set PermitRootLogin no
   ```

3. **Setup fail2ban**:
   ```bash
   apt install fail2ban -y
   systemctl enable fail2ban
   ```

4. **Regular updates**:
   ```bash
   # Setup automatic security updates
   apt install unattended-upgrades -y
   dpkg-reconfigure -plow unattended-upgrades
   ```

## Troubleshooting

### Application won't start
- Check PM2 logs: `pm2 logs magento-mcp-server`
- Verify environment variables: `cat .env`
- Check if port is available: `netstat -tlnp | grep 3000`

### Can't connect from outside
- Check firewall: `ufw status`
- Verify the app is listening on 0.0.0.0: `netstat -tlnp | grep 3000`
- Check DigitalOcean firewall settings in the dashboard

### High memory usage
- Monitor with: `pm2 monit`
- Adjust max_memory_restart in ecosystem.config.js
- Consider upgrading droplet size

## Cost Optimization

- **Basic Droplet**: $6/month (1GB RAM) - suitable for small stores
- **Standard Droplet**: $12/month (2GB RAM) - recommended for production
- **CPU-Optimized**: $24/month (4GB RAM) - for high-traffic stores

Your Magento MCP Server is now deployed and ready to handle requests from ChatGPT or Claude!
