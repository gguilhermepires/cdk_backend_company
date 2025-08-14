import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { successResponse, errorResponse } from '../utils/response';
import { extractUserIdFromHeader } from '../utils/jwt';

const dynamoDb = createDynamoDbClient();
const repository = new CompanyRepository(dynamoDb);
const companyService = new CompanyService(repository);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    // Extract user ID from the Authorization header Bearer token
    const userId = extractUserIdFromHeader(event.headers.Authorization || event.headers.authorization);
    
    if (!userId) {
      return errorResponse('User not authenticated. Please provide a valid Bearer token.', 401);
    }

    // TODO: Implement the actual repository method to get user companies
    // For now, return all companies as a mock implementation
    // In production, this should query: PK: USER#{userId}, SK begins_with COMPANY#
    const companies = await companyService.findAll();
    
    // Mock filtering - in production, this would be done in the repository
    // based on the user-company relationships in DynamoDB
    return successResponse(companies);
    
  } catch (error) {
    console.error("Error fetching user companies:", error);
    return errorResponse('Failed to fetch user companies');
  }
};