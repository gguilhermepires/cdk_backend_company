import jwt from 'jsonwebtoken';

export interface DecodedToken {
  sub: string; // User ID
  email?: string;
  exp: number;
  iat: number;
  [key: string]: any;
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
export function decodeToken(token: string): DecodedToken | null {
  try {
    // For development, we'll decode without verification
    // In production, use jwt.verify() with the proper secret
    const decoded = jwt.decode(token) as DecodedToken;
    
    if (!decoded || !decoded.sub) {
      return null;
    }

    // Check if token is expired
    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp && decoded.exp < now) {
      return null;
    }

    return decoded;
  } catch (error) {
    console.error('Error decoding JWT token:', error);
    return null;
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