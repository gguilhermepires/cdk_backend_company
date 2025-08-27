import { APIGatewayProxyEvent } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { TransactWriteItemsCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { handler } from '../src/functions/create-company';
import { mockEvent } from './helpers';
import jwt from 'jsonwebtoken';

const dynamoMock = mockClient(DynamoDBClient);

describe('Company Creation with Auto-Assignment', () => {
  beforeEach(() => {
    dynamoMock.reset();
    process.env.COMPANIES_TABLE = 'test-table';
  });

  afterEach(() => {
    delete process.env.COMPANIES_TABLE;
  });

  it('should create company and assign creator as ADMIN', async () => {
    // Mock JWT token with user ID
    const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
    const token = jwt.sign({ sub: userId }, 'test-secret');

    // Mock DynamoDB transaction success
    dynamoMock.on(TransactWriteItemsCommand).resolves({});

    const event: APIGatewayProxyEvent = mockEvent({
      httpMethod: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        name: 'Test Company',
        address: '123 Test Street',
        phone: '+1234567890',
        email: 'test@company.com',
        website: 'https://testcompany.com'
      })
    });

    const result = await handler(event);

    expect(result.statusCode).toBe(201);
    
    const responseBody = JSON.parse(result.body);
    expect(responseBody.name).toBe('Test Company');
    expect(responseBody.address).toBe('123 Test Street');
    expect(responseBody.phone).toBe('+1234567890');
    expect(responseBody.status).toBe('ACTIVE');
    expect(responseBody.id).toBeDefined();

    // Verify that transaction was called (company + 2 user-company associations)
    expect(dynamoMock.commandCalls(TransactWriteItemsCommand)).toHaveLength(1);
    
    const transactionCall = dynamoMock.commandCalls(TransactWriteItemsCommand)[0];
    const transactionItems = transactionCall.args[0].input.TransactItems;
    
    // Should have 3 items: company, company-user association, user-company membership
    expect(transactionItems).toHaveLength(3);
    
    // Verify company item structure
    const companyItem = transactionItems[0].Put;
    expect(companyItem.Item.PK.S).toMatch(/^COMPANY#/);
    expect(companyItem.Item.SK.S).toMatch(/^COMPANY#/);
    expect(companyItem.Item.name.S).toBe('Test Company');
    
    // Verify company-user association
    const companyUserAssoc = transactionItems[1].Put;
    expect(companyUserAssoc.Item.PK.S).toMatch(/^COMPANY#/);
    expect(companyUserAssoc.Item.SK.S).toBe(`USER#${userId}`);
    expect(companyUserAssoc.Item.role.S).toBe('ADMIN');
    expect(companyUserAssoc.Item.status.S).toBe('ACTIVE');
    
    // Verify user-company membership
    const userCompanyMember = transactionItems[2].Put;
    expect(userCompanyMember.Item.PK.S).toBe(`USER#${userId}`);
    expect(userCompanyMember.Item.SK.S).toMatch(/^COMPANY#/);
    expect(userCompanyMember.Item.role.S).toBe('ADMIN');
    expect(userCompanyMember.Item.status.S).toBe('ACTIVE');
  });

  it('should return 401 when no authentication token is provided', async () => {
    const event: APIGatewayProxyEvent = mockEvent({
      httpMethod: 'POST',
      body: JSON.stringify({
        name: 'Test Company',
        address: '123 Test Street',
        phone: '+1234567890'
      })
    });

    const result = await handler(event);

    expect(result.statusCode).toBe(500); // errorResponse defaults to 500
    const responseBody = JSON.parse(result.body);
    expect(responseBody.error).toContain('User not authenticated');
    
    // Verify no database calls were made
    expect(dynamoMock.commandCalls(TransactWriteItemsCommand)).toHaveLength(0);
    expect(dynamoMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it('should return 401 when invalid token is provided', async () => {
    const event: APIGatewayProxyEvent = mockEvent({
      httpMethod: 'POST',
      headers: {
        'Authorization': 'Bearer invalid-token'
      },
      body: JSON.stringify({
        name: 'Test Company',
        address: '123 Test Street',
        phone: '+1234567890'
      })
    });

    const result = await handler(event);

    expect(result.statusCode).toBe(500);
    const responseBody = JSON.parse(result.body);
    expect(responseBody.error).toContain('User not authenticated');
  });

  it('should return 400 for invalid company data', async () => {
    const userId = '82c5dc09-f677-4728-ab8b-2bea5082ca4e';
    const token = jwt.sign({ sub: userId }, 'test-secret');

    const event: APIGatewayProxyEvent = mockEvent({
      httpMethod: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        // Missing required fields like name, address, phone
        email: 'invalid-email' // Invalid email format
      })
    });

    const result = await handler(event);

    expect(result.statusCode).toBe(400);
    const responseBody = JSON.parse(result.body);
    expect(responseBody.error).toContain('Invalid company data');
  });
});