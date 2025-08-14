export interface ApiResponse {
  statusCode: number;
  body: string;
  headers?: { [key: string]: string };
}

export const createResponse = (
  statusCode: number,
  data: any,
  headers?: { [key: string]: string }
): ApiResponse => {
  return {
    statusCode,
    body: JSON.stringify(data),
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Credentials': 'true',
      ...headers
    }
  };
};

export const successResponse = (data: any, statusCode: number = 200): ApiResponse => {
  return createResponse(statusCode, data);
};

export const errorResponse = (message: string, statusCode: number = 500): ApiResponse => {
  return createResponse(statusCode, { message });
};

export const notFoundResponse = (message: string = 'Resource not found'): ApiResponse => {
  return createResponse(404, { message });
};

export const badRequestResponse = (message: string = 'Invalid request'): ApiResponse => {
  return createResponse(400, { message });
};

export const createdResponse = (data: any): ApiResponse => {
  return createResponse(201, data);
};