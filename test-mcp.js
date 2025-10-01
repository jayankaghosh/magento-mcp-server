#!/usr/bin/env node

// Simple test script to verify MCP endpoint is working
const { EventSource } = pkg;

const MCP_URL = 'http://localhost:3000/mcp';

console.log('Testing MCP endpoint:', MCP_URL);

const eventSource = new EventSource(MCP_URL);

eventSource.onopen = function(event) {
  console.log('✅ Connection opened');
};

eventSource.onmessage = function(event) {
  console.log('📨 Message received:', event.data);
};

eventSource.addEventListener('connected', function(event) {
  console.log('🔗 Connected event:', event.data);
});

eventSource.addEventListener('ping', function(event) {
  console.log('🏓 Ping event:', event.data);
});

eventSource.addEventListener('error', function(event) {
  console.log('❌ Error event:', event.data);
});

eventSource.onerror = function(event) {
  console.error('💥 Connection error:', event);
  eventSource.close();
  process.exit(1);
};

// Close after 10 seconds
setTimeout(() => {
  console.log('🔚 Closing connection');
  eventSource.close();
  process.exit(0);
}, 10000);
