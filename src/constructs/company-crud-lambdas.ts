import { Construct } from "constructs";
import { Function as LambdaFunction } from "aws-cdk-lib/aws-lambda";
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

  constructor(scope: Construct, id: string, props: CompanyCrudLambdasProps) {
    super(scope, id);

    this.createCompanyLambda = CreateLambda(this, "CreateCompanyLambda", {
      path: path.join(__dirname, "../functions/create-company.ts"),
      bundling: {
        minify: true,
        sourceMap: true,
        target: 'es2022',
        externalModules: ['aws-sdk', '@aws-sdk/*'],
        nodeModules: ['zod', 'uuid']
      }
    });

    this.getCompanyLambda = CreateLambda(this, "GetCompanyLambda", {
      path: path.join(__dirname, "../functions/get-company.ts"),
    });

    this.updateCompanyLambda = CreateLambda(this, "UpdateCompanyLambda", {
      path: path.join(__dirname, "../functions/update-company.ts"),
    });

    this.deleteCompanyLambda = CreateLambda(this, "DeleteCompanyLambda", {
      path: path.join(__dirname, "../functions/delete-company.ts"),
    });

    this.getCompaniesLambda = CreateLambda(this, "GetCompaniesLambda", {
      path: path.join(__dirname, "../functions/get-companies.ts"),
    });

    this.getUserCompaniesLambda = CreateLambda(this, "GetUserCompaniesLambda", {
      path: path.join(__dirname, "../functions/get-user-companies.ts"),
      memorySize: 256
    });

    // Propagate IAM policies to all functions
    for (const statement of props.policyStatements) {
      this.createCompanyLambda.addToRolePolicy(statement);
      this.getCompanyLambda.addToRolePolicy(statement);
      this.updateCompanyLambda.addToRolePolicy(statement);
      this.deleteCompanyLambda.addToRolePolicy(statement);
      this.getCompaniesLambda.addToRolePolicy(statement);
      this.getUserCompaniesLambda.addToRolePolicy(statement);
    }
  }
}