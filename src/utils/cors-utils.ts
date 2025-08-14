import * as apigateway from "aws-cdk-lib/aws-apigateway";

/**
 * CORS Configuration Constants
 */
export const CORS_ALLOW_ORIGINS = apigateway.Cors.ALL_ORIGINS;
export const CORS_ALLOW_All_HEADERS = ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"];
export const CORS_ALLOW_METHODS = {
  // Common method combinations
  GET_POST: ["GET", "POST", "OPTIONS"],
  GET_POST_PUT: ["GET", "POST", "PUT", "OPTIONS"],
  GET_POST_PUT_DELETE: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  POST_ONLY: ["POST", "OPTIONS"],
  GET_ONLY: ["GET", "OPTIONS"],
  PUT_ONLY: ["PUT", "OPTIONS"],
  DELETE_ONLY: ["DELETE", "OPTIONS"],
  ALL_METHODS: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
};

/**
 * CORS Configuration Interface
 */
export interface CorsConfig {
  allowOrigins?: string[];
  allowMethods?: string[];
  allowHeaders?: string[];
}

/**
 * Default CORS configuration
 */
export const DEFAULT_CORS_CONFIG: CorsConfig = {
  allowOrigins: CORS_ALLOW_ORIGINS,
  allowMethods: CORS_ALLOW_METHODS.GET_POST_PUT_DELETE,
  allowHeaders: CORS_ALLOW_All_HEADERS,
};

/**
 * Adds CORS preflight to an API Gateway resource with customizable configuration
 * 
 * @param resource - The API Gateway resource to add CORS to
 * @param config - Optional CORS configuration. Uses defaults if not provided.
 * 
 * @example
 * ```typescript
 * // Basic usage with defaults
 * addCorsToResource(myResource);
 * 
 * // Custom methods
 * addCorsToResource(myResource, {
 *   allowMethods: CORS_ALLOW_METHODS.GET_POST
 * });
 * 
 * // Custom origins and headers
 * addCorsToResource(myResource, {
 *   allowOrigins: ["https://myapp.com"],
 *   allowHeaders: ["Content-Type", "Authorization"]
 * });
 * ```
 */
export function addCorsToResource(
  resource: apigateway.IResource,
  config: CorsConfig = DEFAULT_CORS_CONFIG
): void {
  const corsConfig = {
    ...DEFAULT_CORS_CONFIG,
    ...config,
  };

  resource.addCorsPreflight({
    allowOrigins: corsConfig.allowOrigins!,
    allowMethods: corsConfig.allowMethods!,
    allowHeaders: corsConfig.allowHeaders!,
  });
}

/**
 * Pre-configured CORS functions for common use cases
 */
export const CorsPresets = {
  /**
   * Full CRUD operations (GET, POST, PUT, DELETE)
   */
  fullCrud: (resource: apigateway.IResource) =>
    addCorsToResource(resource, {
      allowMethods: CORS_ALLOW_METHODS.GET_POST_PUT_DELETE,
      allowHeaders: CORS_ALLOW_All_HEADERS
    }),

  /**
   * Read-only operations (GET only)
   */
  readOnly: (resource: apigateway.IResource) =>
    addCorsToResource(resource, {
      allowMethods: CORS_ALLOW_METHODS.GET_ONLY,
    }),

  /**
   * Create operations (POST only)
   */
  createOnly: (resource: apigateway.IResource) =>
    addCorsToResource(resource, {
      allowMethods: CORS_ALLOW_METHODS.POST_ONLY,
    }),

  /**
   * Basic read/write operations (GET, POST, PUT)
   */
  readWrite: (resource: apigateway.IResource) =>
    addCorsToResource(resource, {
      allowMethods: CORS_ALLOW_METHODS.GET_POST_PUT,
    }),
};