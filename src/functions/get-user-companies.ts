import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { successResponse, errorResponse } from '../utils/response';
import { extractUserIdFromHeader } from '../utils/jwt';



export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companyService = new CompanyService();
    // Extract user ID from the Authorization header Bearer token
    const userId = extractUserIdFromHeader(event.headers.Authorization || event.headers.authorization);
    if (!userId) {
      return errorResponse('User not authenticated. Please provide a valid Bearer token.', 401);
    }

    // Get companies associated with the user
    const companies = await companyService.getUserCompanies(userId);
    
    return successResponse(companies);
   // return successResponse(null)
  } catch (error) {
    console.log("Error fetching user companies:", error);
    return errorResponse('Failed to fetch user companies');
  }
};