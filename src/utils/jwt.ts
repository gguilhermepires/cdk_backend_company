import jwt from 'jsonwebtoken';
import { EnvironmentConfig } from '../config/environment';

export interface DecodedToken {
  sub: string; // User ID
  email?: string;
  exp: number;
  iat: number;
  [key: string]: any;
}

export enum JWTError {
  MISSING_SECRET = 'MISSING_SECRET',
  INVALID_TOKEN = 'INVALID_TOKEN',
  EXPIRED_TOKEN = 'EXPIRED_TOKEN',
  TOKEN_NOT_ACTIVE = 'TOKEN_NOT_ACTIVE',
  MISSING_SUBJECT = 'MISSING_SUBJECT',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

export interface JWTValidationResult {
  success: boolean;
  payload?: DecodedToken;
  error?: JWTError;
  message?: string;
}

/**
 * Extracts and validates the Bearer token from Authorization header
 */
export function extractBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader) {
    return null;
  }

  const parts = authorizationHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null;
  }

  return parts[1];
}

/**
 * Decodes a JWT token without verification (for development/testing)
 * In production, you should verify the token with the proper secret/key
 */
/**
 * Verifies and decodes a JWT token using cryptographic signature validation
 * @param token JWT token string
 * @returns Decoded token payload if valid, null otherwise
 */
export function decodeToken(token: string): DecodedToken | null {
  try {
    const secret = EnvironmentConfig.JWT_SECRET;

    // Use jwt.verify() for cryptographic signature validation
    const decoded = jwt.verify(token, secret) as DecodedToken;
    
    if (!decoded || !decoded.sub) {
      console.error('JWT token missing required subject (sub) claim');
      return null;
    }

    // Additional expiration check (jwt.verify already validates exp claim)
    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp && decoded.exp < now) {
      console.error('JWT token has expired');
      return null;
    }

    return decoded;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      if (error.name === 'TokenExpiredError') {
        console.error('JWT token has expired:', error.message);
      } else if (error.name === 'JsonWebTokenError') {
        console.error('Invalid JWT token signature or format:', error.message);
      } else if (error.name === 'NotBeforeError') {
        console.error('JWT token not active yet:', error.message);
      } else {
        console.error('JWT verification failed:', error.message);
      }
    } else {
      console.error('Unexpected error during JWT verification:', error);
    }
    return null;
  }
}

/**
 * Comprehensive JWT verification with detailed error reporting
 * @param token JWT token string
 * @returns Validation result with success status, payload, and error details
 */
export function verifyJwtToken(token: string): JWTValidationResult {
  try {
    let secret: string;
    try {
      secret = EnvironmentConfig.JWT_SECRET;
    } catch (error) {
      return {
        success: false,
        error: JWTError.MISSING_SECRET,
        message: 'JWT_SECRET environment variable is not configured'
      };
    }

    const decoded = jwt.verify(token, secret) as DecodedToken;
    
    if (!decoded || !decoded.sub) {
      return {
        success: false,
        error: JWTError.MISSING_SUBJECT,
        message: 'JWT token missing required subject (sub) claim'
      };
    }

    return {
      success: true,
      payload: decoded
    };
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      if (error.name === 'TokenExpiredError') {
        return {
          success: false,
          error: JWTError.EXPIRED_TOKEN,
          message: 'JWT token has expired'
        };
      } else if (error.name === 'NotBeforeError') {
        return {
          success: false,
          error: JWTError.TOKEN_NOT_ACTIVE,
          message: 'JWT token not active yet'
        };
      } else {
        return {
          success: false,
          error: JWTError.INVALID_TOKEN,
          message: 'Invalid JWT token signature or format'
        };
      }
    }
    
    return {
      success: false,
      error: JWTError.UNKNOWN_ERROR,
      message: error instanceof Error ? error.message : 'Unknown JWT verification error'
    };
  }
}

/**
 * Extracts user ID from Authorization header
 */
export function extractUserIdFromHeader(authorizationHeader?: string): string | null {
  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return null;
  }

  const decoded = decodeToken(token);
  return decoded?.sub || null;
}

/**
 * Securely extracts user ID from Authorization header with comprehensive error handling
 * @param authorizationHeader Authorization header value
 * @returns Object with user ID and HTTP status code for proper error responses
 */
export function extractUserIdFromHeaderSecure(authorizationHeader?: string): {
  userId: string | null;
  statusCode: number;
  error?: string;
} {
  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return {
      userId: null,
      statusCode: 401,
      error: 'Missing or invalid Authorization header. Expected format: Bearer <token>'
    };
  }

  const validationResult = verifyJwtToken(token);
  if (!validationResult.success) {
    switch (validationResult.error) {
      case JWTError.MISSING_SECRET:
        return {
          userId: null,
          statusCode: 500,
          error: 'Server configuration error'
        };
      case JWTError.EXPIRED_TOKEN:
        return {
          userId: null,
          statusCode: 401,
          error: 'Token has expired. Please login again'
        };
      case JWTError.TOKEN_NOT_ACTIVE:
        return {
          userId: null,
          statusCode: 401,
          error: 'Token not yet valid'
        };
      case JWTError.INVALID_TOKEN:
        return {
          userId: null,
          statusCode: 401,
          error: 'Invalid token signature'
        };
      case JWTError.MISSING_SUBJECT:
        return {
          userId: null,
          statusCode: 401,
          error: 'Invalid token payload'
        };
      default:
        return {
          userId: null,
          statusCode: 401,
          error: 'Token validation failed'
        };
    }
  }

  return {
    userId: validationResult.payload!.sub,
    statusCode: 200
  };
}
