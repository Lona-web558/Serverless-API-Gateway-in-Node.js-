// Serverless API Gateway Handler
// Compatible with AWS Lambda and API Gateway
// Can also run locally for development

var https = require('https');
var http = require('http');
var url = require('url');

// Main Lambda handler function
exports.handler = function(event, context, callback) {
    console.log('Incoming request:', JSON.stringify(event));
    
    var response = {
        statusCode: 200,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization'
        },
        body: ''
    };
    
    // Handle CORS preflight
    if (event.httpMethod === 'OPTIONS') {
        response.statusCode = 200;
        response.body = JSON.stringify({ message: 'CORS preflight successful' });
        callback(null, response);
        return;
    }
    
    // Route the request
    routeRequest(event, function(err, result) {
        if (err) {
            response.statusCode = err.statusCode || 500;
            response.body = JSON.stringify({
                error: err.message || 'Internal Server Error',
                requestId: context.requestId
            });
        } else {
            response.statusCode = result.statusCode || 200;
            response.body = JSON.stringify(result.data);
        }
        
        callback(null, response);
    });
};

// Router function
function routeRequest(event, callback) {
    var path = event.path || event.resource;
    var method = event.httpMethod;
    var pathParams = event.pathParameters || {};
    var queryParams = event.queryStringParameters || {};
    var body = null;
    
    // Parse body if present
    if (event.body) {
        try {
            body = JSON.parse(event.body);
        } catch (e) {
            callback({ statusCode: 400, message: 'Invalid JSON in request body' });
            return;
        }
    }
    
    // Route definitions
    if (path === '/health' && method === 'GET') {
        handleHealthCheck(callback);
    } else if (path === '/api/users' && method === 'GET') {
        handleGetUsers(queryParams, callback);
    } else if (path === '/api/users' && method === 'POST') {
        handleCreateUser(body, callback);
    } else if (path.match(/^\/api\/users\/[^/]+$/) && method === 'GET') {
        handleGetUser(pathParams.id, callback);
    } else if (path.match(/^\/api\/users\/[^/]+$/) && method === 'PUT') {
        handleUpdateUser(pathParams.id, body, callback);
    } else if (path.match(/^\/api\/users\/[^/]+$/) && method === 'DELETE') {
        handleDeleteUser(pathParams.id, callback);
    } else if (path === '/api/proxy' && method === 'GET') {
        handleProxyRequest(queryParams, callback);
    } else {
        callback({ statusCode: 404, message: 'Route not found' });
    }
}

// Handler: Health check
function handleHealthCheck(callback) {
    callback(null, {
        statusCode: 200,
        data: {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            service: 'API Gateway'
        }
    });
}

// Handler: Get all users
function handleGetUsers(params, callback) {
    var limit = parseInt(params.limit) || 10;
    var offset = parseInt(params.offset) || 0;
    
    var users = generateMockUsers(limit, offset);
    
    callback(null, {
        statusCode: 200,
        data: {
            users: users,
            total: 100,
            limit: limit,
            offset: offset
        }
    });
}

// Handler: Get single user
function handleGetUser(userId, callback) {
    if (!userId) {
        callback({ statusCode: 400, message: 'User ID is required' });
        return;
    }
    
    var user = {
        id: userId,
        name: 'User ' + userId,
        email: 'user' + userId + '@example.com',
        createdAt: new Date().toISOString()
    };
    
    callback(null, {
        statusCode: 200,
        data: user
    });
}

// Handler: Create user
function handleCreateUser(body, callback) {
    if (!body || !body.name || !body.email) {
        callback({ statusCode: 400, message: 'Name and email are required' });
        return;
    }
    
    var newUser = {
        id: generateId(),
        name: body.name,
        email: body.email,
        createdAt: new Date().toISOString()
    };
    
    callback(null, {
        statusCode: 201,
        data: newUser
    });
}

// Handler: Update user
function handleUpdateUser(userId, body, callback) {
    if (!userId) {
        callback({ statusCode: 400, message: 'User ID is required' });
        return;
    }
    
    if (!body || (!body.name && !body.email)) {
        callback({ statusCode: 400, message: 'At least one field to update is required' });
        return;
    }
    
    var updatedUser = {
        id: userId,
        name: body.name || 'User ' + userId,
        email: body.email || 'user' + userId + '@example.com',
        updatedAt: new Date().toISOString()
    };
    
    callback(null, {
        statusCode: 200,
        data: updatedUser
    });
}

// Handler: Delete user
function handleDeleteUser(userId, callback) {
    if (!userId) {
        callback({ statusCode: 400, message: 'User ID is required' });
        return;
    }
    
    callback(null, {
        statusCode: 200,
        data: {
            message: 'User deleted successfully',
            id: userId
        }
    });
}

// Handler: Proxy external request
function handleProxyRequest(params, callback) {
    var targetUrl = params.url;
    
    if (!targetUrl) {
        callback({ statusCode: 400, message: 'URL parameter is required' });
        return;
    }
    
    var parsedUrl = url.parse(targetUrl);
    var protocol = parsedUrl.protocol === 'https:' ? https : http;
    
    var options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port,
        path: parsedUrl.path,
        method: 'GET'
    };
    
    var req = protocol.request(options, function(res) {
        var data = '';
        
        res.on('data', function(chunk) {
            data += chunk;
        });
        
        res.on('end', function() {
            try {
                var jsonData = JSON.parse(data);
                callback(null, {
                    statusCode: res.statusCode,
                    data: jsonData
                });
            } catch (e) {
                callback(null, {
                    statusCode: res.statusCode,
                    data: { raw: data }
                });
            }
        });
    });
    
    req.on('error', function(err) {
        callback({ statusCode: 502, message: 'Proxy request failed: ' + err.message });
    });
    
    req.end();
}

// Utility: Generate mock users
function generateMockUsers(limit, offset) {
    var users = [];
    var i;
    
    for (i = 0; i < limit; i++) {
        var index = offset + i + 1;
        users.push({
            id: index.toString(),
            name: 'User ' + index,
            email: 'user' + index + '@example.com',
            createdAt: new Date(Date.now() - index * 86400000).toISOString()
        });
    }
    
    return users;
}

// Utility: Generate unique ID
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Local server for development
function startLocalServer(port) {
    var PORT = port || 3000;
    
    var server = http.createServer(function(req, res) {
        var parsedUrl = url.parse(req.url, true);
        var body = '';
        
        // Collect request body
        req.on('data', function(chunk) {
            body += chunk.toString();
        });
        
        req.on('end', function() {
            // Create Lambda-like event object
            var event = {
                httpMethod: req.method,
                path: parsedUrl.pathname,
                resource: parsedUrl.pathname,
                pathParameters: extractPathParameters(parsedUrl.pathname),
                queryStringParameters: parsedUrl.query,
                headers: req.headers,
                body: body || null
            };
            
            // Create Lambda-like context object
            var context = {
                requestId: generateId(),
                functionName: 'local-api-gateway',
                awsRequestId: generateId()
            };
            
            // Call the Lambda handler
            exports.handler(event, context, function(err, response) {
                if (err) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: 'Internal Server Error' }));
                    return;
                }
                
                // Set response headers
                res.writeHead(response.statusCode, response.headers);
                res.end(response.body);
            });
        });
    });
    
    server.listen(PORT, function() {
        console.log('===========================================');
        console.log('API Gateway running on http://localhost:' + PORT);
        console.log('===========================================');
        console.log('Available endpoints:');
        console.log('  GET    /health');
        console.log('  GET    /api/users');
        console.log('  POST   /api/users');
        console.log('  GET    /api/users/{id}');
        console.log('  PUT    /api/users/{id}');
        console.log('  DELETE /api/users/{id}');
        console.log('  GET    /api/proxy?url=<external_url>');
        console.log('===========================================');
    });
    
    return server;
}

// Extract path parameters from URL
function extractPathParameters(pathname) {
    var params = {};
    var userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
    
    if (userMatch) {
        params.id = userMatch[1];
    }
    
    return params;
}

// Check if running directly (not as Lambda)
if (require.main === module) {
    startLocalServer(process.env.PORT || 3000);
}

// Export for both Lambda and local use
module.exports = {
    handler: exports.handler,
    startLocalServer: startLocalServer
};