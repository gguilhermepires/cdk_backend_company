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

    // RBAC Member Management Endpoints

    // /companies/{companyId}/members
    const membersResource = companyIdResource.addResource("members");
    CorsPresets.fullCrud(membersResource);

    // GET /companies/{companyId}/members
    membersResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(lambdas.getCompanyMembersLambda),
      authenticatedOptions
    );

    // POST /companies/{companyId}/members (manage member: add/update/remove)
    membersResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(lambdas.manageMemberLambda),
      authenticatedOptions
    );

    // /companies/{companyId}/invite
    const inviteResource = companyIdResource.addResource("invite");
    CorsPresets.fullCrud(inviteResource);

    // POST /companies/{companyId}/invite (invite member)
    inviteResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(lambdas.inviteMemberLambda),
      authenticatedOptions
    );

    // /companies/{companyId}/transfer-ownership
    const transferOwnershipResource = companyIdResource.addResource("transfer-ownership");
    CorsPresets.fullCrud(transferOwnershipResource);

    // POST /companies/{companyId}/transfer-ownership
    transferOwnershipResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(lambdas.transferOwnershipLambda),
      authenticatedOptions
    );

    // Global invitation acceptance endpoint (not company-specific)
    // /invitations/accept
    const invitationsResource = this.companiesResource.addResource("invitations");
    CorsPresets.fullCrud(invitationsResource);

    const acceptResource = invitationsResource.addResource("accept");
    CorsPresets.fullCrud(acceptResource);

    // POST /companies/invitations/accept
    acceptResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(lambdas.acceptInvitationLambda),
      authenticatedOptions
    );

    // Enhanced RBAC endpoints

    // /companies/{companyId}/bulk-invite
    const bulkInviteResource = companyIdResource.addResource("bulk-invite");
    CorsPresets.fullCrud(bulkInviteResource);

    // POST /companies/{companyId}/bulk-invite
    bulkInviteResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(lambdas.bulkInviteMembersLambda),
      authenticatedOptions
    );

    // /companies/{companyId}/audit-logs
    const auditLogsResource = companyIdResource.addResource("audit-logs");
    CorsPresets.fullCrud(auditLogsResource);

    // GET /companies/{companyId}/audit-logs
    auditLogsResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(lambdas.getAuditLogsLambda),
      authenticatedOptions
    );
  }
}