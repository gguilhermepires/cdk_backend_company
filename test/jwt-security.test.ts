import jwt from 'jsonwebtoken';
import { 
  decodeToken, 
  verifyJwtToken, 
  extractUserIdFromHeaderSecure,
  JWTError 
} from '../src/utils/jwt';

// Mock environment variable
const TEST_SECRET = 'test-secret-key-for-security-validation';

describe('JWT Security Fix Validation', () => {
  beforeEach(() => {
    // Set the JWT secret for testing
    process.env.JWT_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    // Clean up environment
    delete process.env.JWT_SECRET;
  });

  describe('Secure JWT Verification', () => {
    it('should verify valid JWT tokens with correct signature', () => {
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const validToken = jwt.sign(
        { 
          sub: userId, 
          email: 'test@example.com',
          exp: Math.floor(Date.now() / 1000) + 3600 // 1 hour from now
        }, 
        TEST_SECRET
      );

      const result = verifyJwtToken(validToken);
      
      expect(result.success).toBe(true);
      expect(result.payload?.sub).toBe(userId);
      expect(result.error).toBeUndefined();
    });

    it('should reject JWT tokens with invalid signature', () => {
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const invalidToken = jwt.sign(
        { 
          sub: userId, 
          exp: Math.floor(Date.now() / 1000) + 3600 
        }, 
        'wrong-secret' // Different secret - should be rejected
      );

      const result = verifyJwtToken(invalidToken);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe(JWTError.INVALID_TOKEN);
      expect(result.message).toContain('Invalid JWT token signature or format');
    });

    it('should reject expired JWT tokens', () => {
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const expiredToken = jwt.sign(
        { 
          sub: userId, 
          exp: Math.floor(Date.now() / 1000) - 3600 // 1 hour ago (expired)
        }, 
        TEST_SECRET
      );

      const result = verifyJwtToken(expiredToken);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe(JWTError.EXPIRED_TOKEN);
      expect(result.message).toBe('JWT token has expired');
    });

    it('should reject malformed JWT tokens', () => {
      const malformedToken = 'not.a.valid.jwt.token';

      const result = verifyJwtToken(malformedToken);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe(JWTError.INVALID_TOKEN);
      expect(result.message).toContain('Invalid JWT token signature or format');
    });

    it('should handle missing JWT secret gracefully', () => {
      delete process.env.JWT_SECRET;
      
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const validToken = jwt.sign(
        { sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, 
        'any-secret'
      );

      const result = verifyJwtToken(validToken);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe(JWTError.MISSING_SECRET);
      expect(result.message).toBe('JWT_SECRET environment variable is not configured');
    });
  });

  describe('Legacy decodeToken function', () => {
    it('should still work with valid tokens for backward compatibility', () => {
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const validToken = jwt.sign(
        { 
          sub: userId, 
          email: 'test@example.com',
          exp: Math.floor(Date.now() / 1000) + 3600 
        }, 
        TEST_SECRET
      );

      const decoded = decodeToken(validToken);
      
      expect(decoded).toBeTruthy();
      expect(decoded?.sub).toBe(userId);
      expect(decoded?.email).toBe('test@example.com');
    });

    it('should reject invalid tokens (security fix)', () => {
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const invalidToken = jwt.sign(
        { sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, 
        'wrong-secret'
      );

      const decoded = decodeToken(invalidToken);
      
      expect(decoded).toBeNull();
    });
  });

  describe('Secure Header Extraction', () => {
    it('should extract user ID from valid Authorization header', () => {
      const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
      const validToken = jwt.sign(
        { sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, 
        TEST_SECRET
      );

      const result = extractUserIdFromHeaderSecure(`Bearer ${validToken}`);
      
      expect(result.userId).toBe(userId);
      expect(result.statusCode).toBe(200);
      expect(result.error).toBeUndefined();
    });

    it('should return proper HTTP status for missing header', () => {
      const result = extractUserIdFromHeaderSecure();
      
      expect(result.userId).toBeNull();
      expect(result.statusCode).toBe(401);
      expect(result.error).toContain('Missing or invalid Authorization header');
    });

    it('should return proper HTTP status for invalid token', () => {
      const invalidToken = jwt.sign(
        { sub: 'test-user', exp: Math.floor(Date.now() / 1000) + 3600 }, 
        'wrong-secret'
      );

      const result = extractUserIdFromHeaderSecure(`Bearer ${invalidToken}`);
      
      expect(result.userId).toBeNull();
      expect(result.statusCode).toBe(401);
      expect(result.error).toBe('Invalid token signature');
    });

    it('should return proper HTTP status for expired token', () => {
      const expiredToken = jwt.sign(
        { sub: 'test-user', exp: Math.floor(Date.now() / 1000) - 3600 }, 
        TEST_SECRET
      );

      const result = extractUserIdFromHeaderSecure(`Bearer ${expiredToken}`);
      
      expect(result.userId).toBeNull();
      expect(result.statusCode).toBe(401);
      expect(result.error).toBe('Token has expired. Please login again');
    });
  });

  describe('Security Vulnerability Prevention', () => {
    it('should NOT allow forged tokens (prevents the original vulnerability)', () => {
      // This test ensures that the vulnerability is fixed
      // Previously, jwt.decode() would accept any token without signature verification
      
      const forgedPayload = {
        sub: 'malicious-user-id',
        email: 'attacker@example.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
        iat: Math.floor(Date.now() / 1000)
      };

      // Create a token that looks valid but is signed with a different key
      const forgedToken = jwt.sign(forgedPayload, 'attacker-key');

      // The old vulnerable code would have accepted this
      // The new secure code should reject it
      const result = verifyJwtToken(forgedToken);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe(JWTError.INVALID_TOKEN);
      
      // Also test with the header extraction function
      const headerResult = extractUserIdFromHeaderSecure(`Bearer ${forgedToken}`);
      expect(headerResult.userId).toBeNull();
      expect(headerResult.statusCode).toBe(401);
    });

    it('should prevent token manipulation attacks', () => {
      // Create a valid token
      const validToken = jwt.sign(
        { sub: 'original-user', exp: Math.floor(Date.now() / 1000) + 3600 }, 
        TEST_SECRET
      );

      // Manually modify the payload (simulating token manipulation)
      const [header, payload, signature] = validToken.split('.');
      const decodedPayload = JSON.parse(Buffer.from(payload, 'base64url').toString());
      
      // Change the user ID
      decodedPayload.sub = 'malicious-user';
      const manipulatedPayload = Buffer.from(JSON.stringify(decodedPayload)).toString('base64url');
      const manipulatedToken = `${header}.${manipulatedPayload}.${signature}`;

      // The manipulated token should be rejected
      const result = verifyJwtToken(manipulatedToken);
      
      expect(result.success).toBe(false);
      expect(result.error).toBe(JWTError.INVALID_TOKEN);
    });
  });
});