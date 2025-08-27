import jwt from 'jsonwebtoken';
import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler as createCompanyHandler } from '../src/functions/create-company';
import { handler as getUserCompaniesHandler } from '../src/functions/get-user-companies';

// Mock the CompanyService
jest.mock('../src/services/company.service');

const mockEvent = (overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent => ({
  body: null,
  headers: {},
  multiValueHeaders: {},
  httpMethod: 'GET',
  isBase64Encoded: false,
  path: '/',
  pathParameters: null,
  queryStringParameters: null,
  multiValueQueryStringParameters: null,
  stageVariables: null,
  requestContext: {
    accountId: '123456789012',
    apiId: 'test-api',
    protocol: 'HTTP/1.1',
    httpMethod: 'GET',
    path: '/',
    stage: 'test',
    requestId: 'test-request',
    requestTime: '2023-01-01T00:00:00.000Z',
    requestTimeEpoch: 1672531200000,
    authorizer: {},
    identity: {
      cognitoIdentityPoolId: null,
      accountId: null,
      cognitoIdentityId: null,
      caller: null,
      sourceIp: '127.0.0.1',
      principalOrgId: null,
      accessKey: null,
      cognitoAuthenticationType: null,
      cognitoAuthenticationProvider: null,
      userArn: null,
      userAgent: 'test',
      user: null,
      apiKey: null,
      apiKeyId: null,
      clientCert: null
    },
    resourceId: 'test',
    resourcePath: '/'
  },
  resource: '/',
  ...overrides
});

describe('JWT Integration Tests', () => {
  const TEST_SECRET = 'test-integration-secret';
  const TEST_USER_ID = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.COMPANIES_TABLE = 'test-table';
    jest.clearAllMocks();
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
    delete process.env.COMPANIES_TABLE;
  });

  describe('Create Company Function Integration', () => {
    it('should reject requests with invalid JWT tokens', async () => {
      const invalidToken = jwt.sign({ sub: TEST_USER_ID }, 'wrong-secret');
      
      const event = mockEvent({
        httpMethod: 'POST',
        headers: {
          'Authorization': `Bearer ${invalidToken}`
        },
        body: JSON.stringify({
          name: 'Test Company',
          address: '123 Test St',
          phone: '+1234567890'
        })
      });

      const result = await createCompanyHandler(event);
      
      expect(result.statusCode).toBe(401);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Invalid token signature');
    });

    it('should reject requests with expired JWT tokens', async () => {
      const expiredToken = jwt.sign(
        { 
          sub: TEST_USER_ID, 
          exp: Math.floor(Date.now() / 1000) - 3600 // 1 hour ago
        }, 
        TEST_SECRET
      );
      
      const event = mockEvent({
        httpMethod: 'POST',
        headers: {
          'Authorization': `Bearer ${expiredToken}`
        },
        body: JSON.stringify({
          name: 'Test Company',
          address: '123 Test St', 
          phone: '+1234567890'
        })
      });

      const result = await createCompanyHandler(event);
      
      expect(result.statusCode).toBe(401);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Token has expired. Please login again');
    });

    it('should accept requests with valid JWT tokens', async () => {
      // Mock the CompanyService to avoid database interactions
      const mockCompanyService = require('../src/services/company.service').CompanyService;
      mockCompanyService.prototype.createWithOwner = jest.fn().mockResolvedValue({
        id: 'test-company-id',
        name: 'Test Company',
        address: '123 Test St',
        phone: '+1234567890',
        status: 'ACTIVE'
      });

      const validToken = jwt.sign(
        { 
          sub: TEST_USER_ID, 
          exp: Math.floor(Date.now() / 1000) + 3600 // 1 hour from now
        }, 
        TEST_SECRET
      );
      
      const event = mockEvent({
        httpMethod: 'POST',
        headers: {
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({
          name: 'Test Company',
          address: '123 Test St',
          phone: '+1234567890'
        })
      });

      const result = await createCompanyHandler(event);
      
      expect(result.statusCode).toBe(201);
      expect(mockCompanyService.prototype.createWithOwner).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Test Company',
          address: '123 Test St',
          phone: '+1234567890'
        }),
        TEST_USER_ID
      );
    });
  });

  describe('Get User Companies Function Integration', () => {
    it('should reject requests with invalid JWT tokens', async () => {
      const invalidToken = jwt.sign({ sub: TEST_USER_ID }, 'wrong-secret');
      
      const event = mockEvent({
        httpMethod: 'GET',
        headers: {
          'Authorization': `Bearer ${invalidToken}`
        }
      });

      const result = await getUserCompaniesHandler(event);
      
      expect(result.statusCode).toBe(401);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Invalid token signature');
    });

    it('should accept requests with valid JWT tokens', async () => {
      // Mock the CompanyService to avoid database interactions
      const mockCompanyService = require('../src/services/company.service').CompanyService;
      mockCompanyService.prototype.getUserCompanies = jest.fn().mockResolvedValue([
        { id: '1', name: 'Company 1', status: 'ACTIVE' },
        { id: '2', name: 'Company 2', status: 'ACTIVE' }
      ]);

      const validToken = jwt.sign(
        { 
          sub: TEST_USER_ID, 
          exp: Math.floor(Date.now() / 1000) + 3600 
        }, 
        TEST_SECRET
      );
      
      const event = mockEvent({
        httpMethod: 'GET',
        headers: {
          'Authorization': `Bearer ${validToken}`
        }
      });

      const result = await getUserCompaniesHandler(event);
      
      expect(result.statusCode).toBe(200);
      expect(mockCompanyService.prototype.getUserCompanies).toHaveBeenCalledWith(TEST_USER_ID);
    });
  });

  describe('Missing Authorization Header', () => {
    it('should reject requests without Authorization header', async () => {
      const event = mockEvent({
        httpMethod: 'POST',
        body: JSON.stringify({
          name: 'Test Company',
          address: '123 Test St',
          phone: '+1234567890'
        })
      });

      const result = await createCompanyHandler(event);
      
      expect(result.statusCode).toBe(401);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Missing or invalid Authorization header');
    });
  });

  describe('Environment Configuration', () => {
    it('should handle missing JWT_SECRET environment variable', async () => {
      delete process.env.JWT_SECRET;

      const validToken = jwt.sign(
        { 
          sub: TEST_USER_ID, 
          exp: Math.floor(Date.now() / 1000) + 3600 
        }, 
        'any-secret'
      );
      
      const event = mockEvent({
        httpMethod: 'POST',
        headers: {
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({
          name: 'Test Company',
          address: '123 Test St',
          phone: '+1234567890'
        })
      });

      const result = await createCompanyHandler(event);
      
      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Server configuration error');
    });
  });
});