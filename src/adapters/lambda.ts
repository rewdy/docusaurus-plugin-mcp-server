/**
 * AWS Lambda adapter for MCP server
 *
 * Creates an AWS Lambda handler for the MCP server compatible with
 * API Gateway v1 (REST API) and Lambda Function URLs.
 * Converts Lambda events to Web Standard Request and uses the MCP SDK's
 * transport for proper protocol handling.
 *
 * @example
 * // lambda/mcp.js
 * import { createLambdaHandler } from 'docusaurus-plugin-mcp-server/adapters';
 * import path from 'path';
 * import { fileURLToPath } from 'url';
 *
 * const __dirname = path.dirname(fileURLToPath(import.meta.url));
 * const projectRoot = path.join(__dirname, '..');
 *
 * export const handler = createLambdaHandler({
 *   docsPath: path.join(projectRoot, 'build/mcp/docs.json'),
 *   indexPath: path.join(projectRoot, 'build/mcp/search-index.json'),
 *   name: 'my-docs',
 *   baseUrl: 'https://docs.example.com',
 * });
 */

import { McpDocsServer } from '../mcp/server.js';
import type { McpServerConfig } from '../types/index.js';
import { getCorsHeaders } from './cors.js';

/**
 * API Gateway v1 (REST API) event object (simplified interface)
 */
export interface LambdaEvent {
  httpMethod: string;
  headers: Record<string, string> | null;
  multiValueHeaders: Record<string, string[]> | null;
  body: string | null;
  isBase64Encoded: boolean;
  path: string;
  queryStringParameters: Record<string, string> | null;
  requestContext: {
    stage?: string;
    requestId?: string;
    domainName?: string;
  };
}

/**
 * Lambda context object (simplified interface)
 */
export interface LambdaContext {
  functionName: string;
  functionVersion: string;
  invokedFunctionArn: string;
  memoryLimitInMB: string;
  awsRequestId: string;
  logGroupName: string;
  logStreamName: string;
  getRemainingTimeInMillis(): number;
}

/**
 * Lambda function response (API Gateway v1 format)
 */
interface LambdaResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

/**
 * Convert a Lambda event to a Web Standard Request
 */
function eventToRequest(event: LambdaEvent): Request {
  const host = event.headers?.['host'] ?? event.requestContext.domainName ?? 'localhost';
  const proto = event.headers?.['x-forwarded-proto'] ?? 'https';
  const url = `${proto}://${host}${event.path}`;

  const headers = new Headers();
  if (event.headers) {
    for (const [key, value] of Object.entries(event.headers)) {
      headers.set(key, value);
    }
  }

  // Decode body if base64 encoded
  let body: string | null = event.body;
  if (body && event.isBase64Encoded) {
    body = Buffer.from(body, 'base64').toString('utf-8');
  }

  return new Request(url, {
    method: event.httpMethod,
    headers,
    body: event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD' ? body : undefined,
  });
}

/**
 * Convert a Web Standard Response to a Lambda response
 */
async function responseToLambda(
  response: Response,
  additionalHeaders: Record<string, string>
): Promise<LambdaResponse> {
  const headers: Record<string, string> = { ...additionalHeaders };
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });

  const body = await response.text();

  return {
    statusCode: response.status,
    headers,
    body: body || '',
  };
}

/**
 * Create an AWS Lambda handler for the MCP server
 *
 * Compatible with API Gateway v1 (REST API) and Lambda Function URLs.
 * Uses the MCP SDK's WebStandardStreamableHTTPServerTransport for
 * proper protocol handling.
 */
export function createLambdaHandler(config: McpServerConfig) {
  let server: McpDocsServer | null = null;

  function getServer(): McpDocsServer {
    if (!server) {
      server = new McpDocsServer(config);
    }
    return server;
  }

  return async function handler(
    event: LambdaEvent,
    _context: LambdaContext
  ): Promise<LambdaResponse> {
    const corsHeaders = getCorsHeaders();
    const headers = {
      'Content-Type': 'application/json',
      ...corsHeaders,
    };

    // Handle CORS preflight
    if (event.httpMethod === 'OPTIONS') {
      return {
        statusCode: 204,
        headers: corsHeaders,
        body: '',
      };
    }

    // Handle GET requests for health check
    if (event.httpMethod === 'GET') {
      const mcpServer = getServer();
      const status = await mcpServer.getStatus();
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify(status),
      };
    }

    // Only allow POST requests for MCP
    if (event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: {
            code: -32600,
            message: 'Method not allowed. Use POST for MCP requests, GET for status.',
          },
        }),
      };
    }

    try {
      const mcpServer = getServer();

      // Convert Lambda event to Web Standard Request
      const request = eventToRequest(event);

      // Use the SDK's Web Standard transport to handle the request
      const response = await mcpServer.handleWebRequest(request);

      // Convert back to Lambda response format with CORS headers
      return await responseToLambda(response, corsHeaders);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('MCP Server Error:', error);
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: {
            code: -32603,
            message: `Internal server error: ${errorMessage}`,
          },
        }),
      };
    }
  };
}
