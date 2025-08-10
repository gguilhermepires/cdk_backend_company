import { APIGatewayProxyResult } from 'aws-lambda';

export function successResponse(data: any): APIGatewayProxyResult {
  return {
    statusCode: 200,
    headers: { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify(data)
  };
}

export function createdResponse(data: any): APIGatewayProxyResult {
  return {
    statusCode: 201,
    headers: { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify(data)
  };
}

export function notFoundResponse(message: string): APIGatewayProxyResult {
  return {
    statusCode: 404,
    headers: { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify({ error: message })
  };
}

export function errorResponse(
  err: Error, 
  statusCode: number = 500,
  message?: string
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify({ 
      error: message || err.message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    })
  };
}