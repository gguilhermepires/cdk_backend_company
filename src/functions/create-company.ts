import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanySchema } from '../models/company.schema';
import { createdResponse, badRequestResponse, errorResponse } from '../utils/response';
import { extractUserIdFromHeaderSecure } from '../utils/jwt';

const companyService = new CompanyService();

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    if (!event.body) {
      return badRequestResponse('Request body is required');
    }

    // Extract user ID from Authorization header with secure JWT verification
    const authResult = extractUserIdFromHeaderSecure(event.headers.Authorization || event.headers.authorization);
    if (!authResult.userId) {
      return errorResponse(authResult.error || 'Authentication failed', authResult.statusCode);
    }
    const userId = authResult.userId;

    let requestBody;
    try {
      requestBody = JSON.parse(event.body);
    } catch (e) {
      return badRequestResponse('Invalid JSON format in request body');
    }

    const parsedCompany = CompanySchema.parse(requestBody);
    
    // Create company with automatic owner assignment
    const newCompany = await companyService.createWithOwner(parsedCompany, userId);

    return createdResponse(newCompany);
  } catch (error) {
    console.error("Error creating company:", error);
    if (error instanceof Error && error.name === 'ZodError') {
      return badRequestResponse('Invalid company data: ' + error.message);
    }
    return errorResponse('Failed to create company: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
};