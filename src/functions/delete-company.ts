import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { successResponse, badRequestResponse, notFoundResponse, errorResponse } from '../utils/response';

const companyService = new CompanyService();

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companyId = event.pathParameters?.companyId;
    if (!companyId) {
      return badRequestResponse('Company ID is required');
    }

    const deletedCompany = await companyService.remove(companyId);
    
    return successResponse({
      message: 'Company successfully deleted',
      company: deletedCompany
    });
  } catch (error) {
    console.error("Error deleting company:", error);
    if (error instanceof Error && error.message === 'Company not found') {
      return notFoundResponse(error.message);
    }
    return errorResponse('Failed to delete company');
  }
};