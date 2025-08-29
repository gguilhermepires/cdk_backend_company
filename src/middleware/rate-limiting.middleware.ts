import middy from '@middy/core';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

interface RateLimitRule {
  maxRequests: number;
  windowMs: number;
  keyGenerator?: (event: APIGatewayProxyEvent) => string;
  message?: string;
}

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

/**
 * In-memory rate limiting middleware
 * In production, consider using Redis or DynamoDB for distributed rate limiting
 */
class RateLimiter {
  private static instance: RateLimiter;
  private requests: Map<string, RateLimitEntry> = new Map();

  public static getInstance(): RateLimiter {
    if (!RateLimiter.instance) {
      RateLimiter.instance = new RateLimiter();
    }
    return RateLimiter.instance;
  }

  /**
   * Check if request is within rate limit
   */
  public checkRateLimit(key: string, rule: RateLimitRule): {
    allowed: boolean;
    remaining: number;
    resetTime: number;
    retryAfter?: number;
  } {
    const now = Date.now();
    const entry = this.requests.get(key);

    if (!entry || now > entry.resetTime) {
      // First request or window has expired
      const newEntry: RateLimitEntry = {
        count: 1,
        resetTime: now + rule.windowMs
      };
      this.requests.set(key, newEntry);

      return {
        allowed: true,
        remaining: rule.maxRequests - 1,
        resetTime: newEntry.resetTime
      };
    }

    if (entry.count >= rule.maxRequests) {
      // Rate limit exceeded
      return {
        allowed: false,
        remaining: 0,
        resetTime: entry.resetTime,
        retryAfter: Math.ceil((entry.resetTime - now) / 1000)
      };
    }

    // Increment counter
    entry.count++;
    this.requests.set(key, entry);

    return {
      allowed: true,
      remaining: rule.maxRequests - entry.count,
      resetTime: entry.resetTime
    };
  }

  /**
   * Clean expired entries
   */
  public cleanup(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];

    for (const [key, entry] of this.requests.entries()) {
      if (now > entry.resetTime) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.requests.delete(key));
  }
}

/**
 * Default key generator - uses IP address
 */
const defaultKeyGenerator = (event: APIGatewayProxyEvent): string => {
  return event.requestContext.identity?.sourceIp || 
         event.headers['X-Forwarded-For'] || 
         event.headers['x-forwarded-for'] || 
         'unknown-ip';
};

/**
 * User-based key generator - uses user ID from JWT
 */
export const userBasedKeyGenerator = (event: APIGatewayProxyEvent): string => {
  const userId = event.requestContext.authorizer?.claims?.sub;
  return userId ? `user:${userId}` : defaultKeyGenerator(event);
};

/**
 * Company-based key generator - uses user ID + company ID
 */
export const companyBasedKeyGenerator = (event: APIGatewayProxyEvent): string => {
  const userId = event.requestContext.authorizer?.claims?.sub;
  const companyId = event.pathParameters?.companyId;
  
  if (userId && companyId) {
    return `user:${userId}:company:${companyId}`;
  }
  
  return userId ? `user:${userId}` : defaultKeyGenerator(event);
};

/**
 * Rate limiting middleware
 */
export const rateLimitMiddleware = (rule: RateLimitRule): middy.MiddlewareObj<APIGatewayProxyEvent, APIGatewayProxyResult> => {
  const rateLimiter = RateLimiter.getInstance();
  const keyGenerator = rule.keyGenerator || defaultKeyGenerator;

  // Cleanup expired entries every 5 minutes
  const cleanupInterval = setInterval(() => {
    rateLimiter.cleanup();
  }, 5 * 60 * 1000);

  return {
    before: async (request) => {
      try {
        const key = keyGenerator(request.event);
        const result = rateLimiter.checkRateLimit(key, rule);

        if (!result.allowed) {
          const response: APIGatewayProxyResult = {
            statusCode: 429,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'GET,HEAD,PUT,PATCH,POST,DELETE',
              'Access-Control-Allow-Headers': 'Content-Type,Authorization',
              'X-RateLimit-Limit': rule.maxRequests.toString(),
              'X-RateLimit-Remaining': result.remaining.toString(),
              'X-RateLimit-Reset': result.resetTime.toString(),
              'Retry-After': result.retryAfter?.toString() || '60'
            },
            body: JSON.stringify({
              error: rule.message || 'Rate limit exceeded',
              code: 'RATE_LIMIT_EXCEEDED',
              retryAfter: result.retryAfter,
              limit: rule.maxRequests,
              window: rule.windowMs / 1000 // Convert to seconds
            }),
          };
          
          throw new Error(JSON.stringify(response));
        }

        // Add rate limit headers to successful responses
        (request as any).rateLimitHeaders = {
          'X-RateLimit-Limit': rule.maxRequests.toString(),
          'X-RateLimit-Remaining': result.remaining.toString(),
          'X-RateLimit-Reset': result.resetTime.toString()
        };

      } catch (error: any) {
        // If error is our rate limit response, re-throw it
        if (error.message.startsWith('{"statusCode":429')) {
          throw error;
        }
        
        // For other errors, log and continue
        console.error('Rate limiting error:', error);
      }
    },

    after: async (request) => {
      // Add rate limit headers to response
      const headers = (request as any).rateLimitHeaders;
      if (headers && request.response) {
        request.response.headers = {
          ...request.response.headers,
          ...headers
        };
      }
    },

    onError: async () => {
      // Cleanup interval on Lambda termination
      if (cleanupInterval) {
        clearInterval(cleanupInterval);
      }
    }
  };
};

/**
 * Predefined rate limiting rules
 */
export const RateLimitRules = {
  // General API calls - 100 requests per minute
  general: {
    maxRequests: 100,
    windowMs: 60 * 1000,
    message: 'Too many requests. Please try again later.'
  },

  // Invitation endpoints - 10 requests per minute per user
  invitations: {
    maxRequests: 10,
    windowMs: 60 * 1000,
    keyGenerator: userBasedKeyGenerator,
    message: 'Too many invitation requests. Please try again later.'
  },

  // Bulk operations - 5 requests per hour per user
  bulkOperations: {
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
    keyGenerator: userBasedKeyGenerator,
    message: 'Too many bulk operations. Please try again in an hour.'
  },

  // Authentication endpoints - 20 attempts per minute per IP
  authentication: {
    maxRequests: 20,
    windowMs: 60 * 1000,
    message: 'Too many authentication attempts. Please try again later.'
  },

  // Company creation - 5 per hour per user
  companyCreation: {
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
    keyGenerator: userBasedKeyGenerator,
    message: 'Too many companies created. Please try again later.'
  },

  // Audit logs - 50 requests per minute per company
  auditLogs: {
    maxRequests: 50,
    windowMs: 60 * 1000,
    keyGenerator: companyBasedKeyGenerator,
    message: 'Too many audit log requests. Please try again later.'
  }
};