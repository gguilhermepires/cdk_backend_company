import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { successResponse, errorResponse } from '../utils/response';
import { extractUserIdFromHeaderSecure } from '../utils/jwt';



export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companyService = new CompanyService();
    // Extract user ID from Authorization header with secure JWT verification
    const authResult = extractUserIdFromHeaderSecure(event.headers.Authorization || event.headers.authorization);
    if (!authResult.userId) {
      return errorResponse(authResult.error || 'Authentication failed', authResult.statusCode);
    }
    const userId = authResult.userId;

    // Get companies associated with the user
    const companies = await companyService.getUserCompanies(userId);
    
    return successResponse(companies);
   // return successResponse(null)
  } catch (error) {
    console.log("Error fetching user companies:", error);
    return errorResponse('Failed to fetch user companies');
  }
};