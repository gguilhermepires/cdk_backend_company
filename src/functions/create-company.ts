import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { AuditService } from '../services/audit.service';
import { CompanySchema } from '../models/company.schema';
import { createdResponse, badRequestResponse, errorResponse } from '../utils/response';
import { extractUserIdFromHeaderSecure } from '../utils/jwt';
import { v4 as uuidv4 } from 'uuid';

const companyService = new CompanyService();
const auditService = new AuditService();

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
    
    // Extract metadata for audit logging
    const ipAddress = event.headers['X-Forwarded-For'] || 
                     event.headers['x-forwarded-for'] || 
                     event.requestContext.identity?.sourceIp;
    const userAgent = event.headers['User-Agent'] || event.headers['user-agent'];
    const correlationId = event.headers['X-Correlation-ID'] || 
                         event.headers['x-correlation-id'] || 
                         uuidv4();
    
    // Create company with automatic owner assignment
    const newCompany = await companyService.createWithOwner(parsedCompany, userId);

    // Log company creation
    await auditService.logCompanyCreated(
      userId,
      newCompany.id!,
      newCompany,
      { ipAddress, userAgent, correlationId }
    );

    return createdResponse(newCompany);
  } catch (error) {
    console.error("Error creating company:", error);
    if (error instanceof Error && error.name === 'ZodError') {
      return badRequestResponse('Invalid company data: ' + error.message);
    }
    return errorResponse('Failed to create company: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
};