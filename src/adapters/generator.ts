/**
 * Adapter file generator
 *
 * Generates platform-specific adapter files for deploying the MCP server.
 */

export type Platform = 'vercel' | 'netlify' | 'cloudflare' | 'lambda';

export type LambdaFramework = 'sam' | 'serverless' | 'terraform';

export interface GeneratorOptions {
  /** Target platform */
  platform: Platform;
  /** Server name */
  name: string;
  /** Base URL for the documentation site */
  baseUrl: string;
  /** Output path for the generated files (defaults to current directory) */
  outputPath?: string;
  /** Only used when platform === 'lambda'. Defaults to 'sam'. */
  lambdaFramework?: LambdaFramework;
}

export interface GeneratedFile {
  /** Relative path for the file */
  path: string;
  /** File contents */
  content: string;
  /** Description of the file */
  description: string;
}

/**
 * Generate adapter files for a specific platform
 */
export function generateAdapterFiles(options: GeneratorOptions): GeneratedFile[] {
  const { platform, name, baseUrl } = options;

  switch (platform) {
    case 'vercel':
      return generateVercelFiles(name, baseUrl);
    case 'netlify':
      return generateNetlifyFiles(name, baseUrl);
    case 'cloudflare':
      return generateCloudflareFiles(name, baseUrl);
    case 'lambda':
      return generateLambdaFiles(name, baseUrl, options.lambdaFramework ?? 'sam');
    default:
      throw new Error(`Unknown platform: ${platform}`);
  }
}

function generateVercelFiles(name: string, baseUrl: string): GeneratedFile[] {
  return [
    {
      path: 'api/mcp.js',
      description: 'Vercel serverless function for MCP server',
      content: `/**
 * Vercel API route for MCP server
 * Deploy to Vercel and this will be available at /api/mcp
 */

import { createVercelHandler } from 'docusaurus-plugin-mcp-server/adapters';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, '..');

export default createVercelHandler({
  docsPath: path.join(projectRoot, 'build/mcp/docs.json'),
  indexPath: path.join(projectRoot, 'build/mcp/search-index.json'),
  name: '${name}',
  version: '1.0.0',
  baseUrl: '${baseUrl}',
});
`,
    },
    {
      path: 'vercel.json',
      description: 'Vercel configuration (merge with existing if present)',
      content: `{
  "functions": {
    "api/mcp.js": {
      "includeFiles": "build/mcp/**"
    }
  },
  "rewrites": [
    {
      "source": "/mcp",
      "destination": "/api/mcp"
    }
  ]
}
`,
    },
  ];
}

function generateNetlifyFiles(name: string, baseUrl: string): GeneratedFile[] {
  return [
    {
      path: 'netlify/functions/mcp.js',
      description: 'Netlify serverless function for MCP server',
      content: `/**
 * Netlify function for MCP server
 * Deploy to Netlify and this will be available at /.netlify/functions/mcp
 */

import { createNetlifyHandler } from 'docusaurus-plugin-mcp-server/adapters';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, '../..');

export const handler = createNetlifyHandler({
  docsPath: path.join(projectRoot, 'build/mcp/docs.json'),
  indexPath: path.join(projectRoot, 'build/mcp/search-index.json'),
  name: '${name}',
  version: '1.0.0',
  baseUrl: '${baseUrl}',
});
`,
    },
    {
      path: 'netlify.toml',
      description: 'Netlify configuration (merge with existing if present)',
      content: `[build]
  publish = "build"
  command = "npm run build"

[functions]
  directory = "netlify/functions"
  included_files = ["build/mcp/**"]

[[redirects]]
  from = "/mcp"
  to = "/.netlify/functions/mcp"
  status = 200
`,
    },
  ];
}

function generateCloudflareFiles(name: string, baseUrl: string): GeneratedFile[] {
  return [
    {
      path: 'workers/mcp.js',
      description: 'Cloudflare Worker for MCP server',
      content: `/**
 * Cloudflare Worker for MCP server
 *
 * Note: This requires bundling docs.json and search-index.json with the worker,
 * or using Cloudflare KV/R2 for storage.
 *
 * For bundling, use wrangler with custom build configuration.
 */

import { createCloudflareHandler } from 'docusaurus-plugin-mcp-server/adapters';

// Option 1: Import bundled data (requires bundler configuration)
// import docs from '../build/mcp/docs.json';
// import searchIndex from '../build/mcp/search-index.json';

// Option 2: Use KV bindings (requires KV namespace configuration)
// const docs = await env.MCP_KV.get('docs', { type: 'json' });
// const searchIndex = await env.MCP_KV.get('search-index', { type: 'json' });

export default {
  fetch: createCloudflareHandler({
    name: '${name}',
    version: '1.0.0',
    baseUrl: '${baseUrl}',
    // docsPath and indexPath are used for file-based loading
    // For Workers, you'll need to configure data loading differently
    docsPath: './mcp/docs.json',
    indexPath: './mcp/search-index.json',
  }),
};
`,
    },
    {
      path: 'wrangler.toml',
      description: 'Cloudflare Wrangler configuration',
      content: `name = "${name}-mcp"
main = "workers/mcp.js"
compatibility_date = "2024-01-01"

# Uncomment to use KV for storing docs
# [[kv_namespaces]]
# binding = "MCP_KV"
# id = "your-kv-namespace-id"

# Static assets (the Docusaurus build)
# [site]
# bucket = "./build"
`,
    },
  ];
}

function generateLambdaFiles(
  name: string,
  baseUrl: string,
  framework: LambdaFramework
): GeneratedFile[] {
  const handlerFile: GeneratedFile = {
    path: 'lambda/mcp.js',
    description: 'AWS Lambda handler for MCP server',
    content: `/**
 * AWS Lambda handler for MCP server
 * Deploy with API Gateway and this will be available at /mcp
 */

import { createLambdaHandler } from 'docusaurus-plugin-mcp-server/adapters';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, '..');

export const handler = createLambdaHandler({
  docsPath: path.join(projectRoot, 'build/mcp/docs.json'),
  indexPath: path.join(projectRoot, 'build/mcp/search-index.json'),
  name: '${name}',
  version: '1.0.0',
  baseUrl: '${baseUrl}',
});
`,
  };

  if (framework === 'sam') {
    return [
      handlerFile,
      {
        path: 'template.yaml',
        description: 'AWS SAM template',
        content: `AWSTemplateFormatVersion: '2010-09-09'
Transform: AWS::Serverless-2016-10-31
Resources:
  McpFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: lambda/mcp.handler
      Runtime: nodejs20.x
      Events:
        McpApi:
          Type: Api
          Properties:
            Path: /mcp
            Method: ANY
`,
      },
    ];
  }

  if (framework === 'serverless') {
    return [
      handlerFile,
      {
        path: 'serverless.yml',
        description: 'Serverless Framework configuration',
        content: `service: ${name}-mcp
provider:
  name: aws
  runtime: nodejs20.x
functions:
  mcp:
    handler: lambda/mcp.handler
    events:
      - httpApi:
          path: /mcp
          method: ANY
`,
      },
    ];
  }

  // terraform
  return [
    handlerFile,
    {
      path: 'main.tf',
      description: 'Terraform provider and archive configuration',
      content: `terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "\${path.module}/lambda"
  output_path = "\${path.module}/lambda.zip"
}
`,
    },
    {
      path: 'lambda.tf',
      description: 'Terraform Lambda and API Gateway resources',
      content: `resource "aws_iam_role" "lambda_exec" {
  name = "${name}-mcp-lambda-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_lambda_function" "mcp" {
  function_name    = "${name}-mcp"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  handler          = "mcp.handler"
  runtime          = "nodejs20.x"
  role             = aws_iam_role.lambda_exec.arn
}

resource "aws_api_gateway_rest_api" "mcp" {
  name = "${name}-mcp"
}

resource "aws_api_gateway_resource" "mcp" {
  rest_api_id = aws_api_gateway_rest_api.mcp.id
  parent_id   = aws_api_gateway_rest_api.mcp.root_resource_id
  path_part   = "mcp"
}

resource "aws_api_gateway_method" "mcp" {
  rest_api_id   = aws_api_gateway_rest_api.mcp.id
  resource_id   = aws_api_gateway_resource.mcp.id
  http_method   = "ANY"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "mcp" {
  rest_api_id             = aws_api_gateway_rest_api.mcp.id
  resource_id             = aws_api_gateway_resource.mcp.id
  http_method             = aws_api_gateway_method.mcp.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.mcp.invoke_arn
}

resource "aws_lambda_permission" "api_gw" {
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.mcp.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "\${aws_api_gateway_rest_api.mcp.execution_arn}/*/*"
}

resource "aws_api_gateway_deployment" "mcp" {
  rest_api_id = aws_api_gateway_rest_api.mcp.id
  depends_on  = [aws_api_gateway_integration.mcp]
  stage_name  = "prod"
}
`,
    },
  ];
}
