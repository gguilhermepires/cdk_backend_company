import { Construct } from "constructs";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import { CompanyCrudLambdas } from "./company-crud-lambdas";
import { CorsPresets } from "../utils/cors-utils";

export interface CompanyApiProps {
  /**
   * Parent resource to hang the /companies resource from
   */
  parentResource: apigateway.IResource;
  lambdas: CompanyCrudLambdas;
  authenticatedOptions: apigateway.MethodOptions;
}

/**
 * CompanyApi encapsulates the company CRUD routes under /companies
 */
export class CompanyApi extends Construct {
  public readonly companiesResource: apigateway.IResource;

  constructor(scope: Construct, id: string, props: CompanyApiProps) {
    super(scope, id);

    const {
      parentResource,
      lambdas,
      authenticatedOptions,
    } = props;

    // /companies
    this.companiesResource = parentResource.addResource("companies")
    
    // Add CORS for all company endpoints
    CorsPresets.fullCrud(this.companiesResource);

    // GET /companies
    this.companiesResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(lambdas.getCompaniesLambda),
      authenticatedOptions
    );

    // POST /companies
    this.companiesResource.addMethod(
      "POST", 
      new apigateway.LambdaIntegration(lambdas.createCompanyLambda),
      authenticatedOptions
    );

    // /user resource for user-specific endpoints
    const userResource = this.companiesResource.getResource("user") ?? this.companiesResource.addResource("user");
    CorsPresets.fullCrud(userResource);
    // /user/companies - Get companies that the current user belongs to
    userResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(lambdas.getUserCompaniesLambda),
      authenticatedOptions,
      

    );

    // /companies/{companyId}
    const companyIdResource = this.companiesResource.addResource("{companyId}");
    CorsPresets.fullCrud(companyIdResource);

    // GET /companies/{companyId}
    companyIdResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(lambdas.getCompanyLambda),
      authenticatedOptions
    );

    // PUT /companies/{companyId}
    companyIdResource.addMethod(
      "PUT",
      new apigateway.LambdaIntegration(lambdas.updateCompanyLambda),
      authenticatedOptions
    );

    // DELETE /companies/{companyId}
    companyIdResource.addMethod(
      "DELETE",
      new apigateway.LambdaIntegration(lambdas.deleteCompanyLambda),
      authenticatedOptions
    );
  }
}