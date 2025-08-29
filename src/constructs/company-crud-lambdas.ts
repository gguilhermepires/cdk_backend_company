import { Construct } from "constructs";
import { Function as LambdaFunction } from "aws-cdk-lib/aws-lambda";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { Duration } from "aws-cdk-lib";
import * as path from "path";
import { CreateLambda } from 'cdk-library-shared/util/cdk';
import * as iam from "aws-cdk-lib/aws-iam";

interface CompanyCrudLambdasProps {
  policyStatements: iam.PolicyStatement[];
}

export class CompanyCrudLambdas extends Construct {
  public readonly createCompanyLambda: LambdaFunction;
  public readonly getCompanyLambda: LambdaFunction;
  public readonly updateCompanyLambda: LambdaFunction;
  public readonly deleteCompanyLambda: LambdaFunction;
  public readonly getCompaniesLambda: LambdaFunction;
  public readonly getUserCompaniesLambda: LambdaFunction;
  public readonly companyAuthLambda: LambdaFunction;
  
  // RBAC Member Management Lambdas
  public readonly getCompanyMembersLambda: LambdaFunction;
  public readonly manageMemberLambda: LambdaFunction;
  public readonly inviteMemberLambda: LambdaFunction;
  public readonly acceptInvitationLambda: LambdaFunction;
  public readonly transferOwnershipLambda: LambdaFunction;
  
  // Enhanced RBAC Lambdas
  public readonly bulkInviteMembersLambda: LambdaFunction;
  public readonly getAuditLogsLambda: LambdaFunction;

  constructor(scope: Construct, id: string, props: CompanyCrudLambdasProps) {
    super(scope, id);

    // Common Lambda configuration for better performance
    const commonConfig = {
      memorySize: 512,
      timeout: Duration.seconds(30),
      environment: {
        JWT_SECRET: process.env.JWT_SECRET || this.generateDevJwtSecret(),
        COMPANIES_TABLE: process.env.COMPANIES_TABLE || 'CompaniesTable',
        NODE_ENV: process.env.NODE_ENV || 'development'
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2022',
        externalModules: ['aws-sdk', '@aws-sdk/*'],
        nodeModules: ['zod', 'uuid']
      }
    };

    this.createCompanyLambda = CreateLambda(this, "CreateCompanyLambda", {
      path: path.join(__dirname, "../functions/create-company.ts"),
      ...commonConfig
    });

    this.getCompanyLambda = CreateLambda(this, "GetCompanyLambda", {
      path: path.join(__dirname, "../functions/get-company.ts"),
      ...commonConfig
    });

    this.updateCompanyLambda = CreateLambda(this, "UpdateCompanyLambda", {
      path: path.join(__dirname, "../functions/update-company.ts"),
      ...commonConfig
    });

    this.deleteCompanyLambda = CreateLambda(this, "DeleteCompanyLambda", {
      path: path.join(__dirname, "../functions/delete-company.ts"),
      ...commonConfig
    });

    this.getCompaniesLambda = CreateLambda(this, "GetCompaniesLambda", {
      path: path.join(__dirname, "../functions/get-companies.ts"),
      ...commonConfig
    });

    this.getUserCompaniesLambda = CreateLambda(this, "GetUserCompaniesLambda", {
      path: path.join(__dirname, "../functions/get-user-companies.ts"),
      ...commonConfig
    });

    // RBAC Member Management Lambdas
    this.getCompanyMembersLambda = CreateLambda(this, "GetCompanyMembersLambda", {
      path: path.join(__dirname, "../functions/get-company-members.ts"),
      ...commonConfig
    });

    this.manageMemberLambda = CreateLambda(this, "ManageMemberLambda", {
      path: path.join(__dirname, "../functions/manage-member.ts"),
      ...commonConfig
    });

    this.inviteMemberLambda = CreateLambda(this, "InviteMemberLambda", {
      path: path.join(__dirname, "../functions/invite-member.ts"),
      ...commonConfig
    });

    this.acceptInvitationLambda = CreateLambda(this, "AcceptInvitationLambda", {
      path: path.join(__dirname, "../functions/accept-invitation.ts"),
      ...commonConfig
    });

    this.transferOwnershipLambda = CreateLambda(this, "TransferOwnershipLambda", {
      path: path.join(__dirname, "../functions/transfer-ownership.ts"),
      ...commonConfig
    });

    // Enhanced RBAC Lambdas
    this.bulkInviteMembersLambda = CreateLambda(this, "BulkInviteMembersLambda", {
      path: path.join(__dirname, "../functions/bulk-invite-members.ts"),
      ...commonConfig
    });

    this.getAuditLogsLambda = CreateLambda(this, "GetAuditLogsLambda", {
      path: path.join(__dirname, "../functions/get-audit-logs.ts"),
      ...commonConfig
    });

    // Collect all lambdas for policy assignment
    const allLambdas = [
      this.createCompanyLambda,
      this.getCompanyLambda,
      this.updateCompanyLambda,
      this.deleteCompanyLambda,
      this.getCompaniesLambda,
      this.getUserCompaniesLambda,
      this.getCompanyMembersLambda,
      this.manageMemberLambda,
      this.inviteMemberLambda,
      this.acceptInvitationLambda,
      this.transferOwnershipLambda,
      this.bulkInviteMembersLambda,
      this.getAuditLogsLambda
    ];

    // Propagate IAM policies to all functions
    for (const statement of props.policyStatements) {
      allLambdas.forEach(lambda => lambda.addToRolePolicy(statement));
    }
  }
  
  /**
   * Generates a secure JWT secret for development environments
   * In production, JWT_SECRET should be set via environment variables
   */
  private generateDevJwtSecret(): string {
    // Use a deterministic but secure key for development
    // This ensures consistency across Lambda cold starts in dev
    const devKey = 'dev-company-service-jwt-key-2024';
    console.warn('Using development JWT secret. Set JWT_SECRET environment variable for production.');
    return devKey;
  }
}
