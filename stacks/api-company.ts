import { Fn, Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import { CompanyCrudLambdas } from "../src/constructs/company-crud-lambdas";
import { CompanyApi } from "../src/constructs/company-api";
import { ApiProtection } from 'cdk-library-shared/auth/api-protection';
import { CorsPresets } from "../src/utils/cors-utils";

type ApiCompanyStackProps = StackProps;

function createLambdas(scope: Construct) {
  const companyCrudLambdas = new CompanyCrudLambdas(
    scope,
    "CompanyCrudLambdas",
    {
      policyStatements: [
        new iam.PolicyStatement({
          effect: iam.Effect.ALLOW,
          actions: [
            'dynamodb:PutItem',
            'dynamodb:GetItem',
            'dynamodb:UpdateItem',
            'dynamodb:DeleteItem',
            'dynamodb:Query',
            'dynamodb:Scan'
          ],
          resources: ["*"]
        })
      ],
    });
  
  return {
    companyCrudLambdas,
  };
}

function createEndpoints(scope: Construct, mainApi: apigateway.IRestApi, lambdas: {
  companyCrudLambdas: CompanyCrudLambdas;
}, allAuthenticatedOptions: apigateway.MethodOptions) {
 
  // Construct-based API composition
  new CompanyApi(scope, "CompanyApi", {
    parentResource: mainApi.root,
    lambdas: lambdas.companyCrudLambdas,
    authenticatedOptions: allAuthenticatedOptions,
  });
}

export class ApiCompanyStack extends Stack {
  constructor(scope: Construct, id: string, props?: ApiCompanyStackProps) {
    super(scope, id, props);

    // Get JWT secret from context or environment
    const jwtSecret = this.node.tryGetContext('jwtSecret') || process.env.JWT_SECRET;
    if (!jwtSecret && process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be provided for production deployment');
    }

    // Set environment variables for Lambda functions
    if (jwtSecret) {
      process.env.JWT_SECRET = jwtSecret;
    }

    const mainApiId = Fn.importValue("mainApiId");
    const mainApiRootResourceId = Fn.importValue("mainApiRootResourceId");

    const mainApi = apigateway.RestApi.fromRestApiAttributes(
      this,
      "importedMainApi",
      {
        restApiId: mainApiId,
        rootResourceId: mainApiRootResourceId,
      }
    );

    ApiProtection.initialize(this);
    const allAuthenticatedOptions = ApiProtection.publicEndpoint();

    const lambdas = createLambdas(this);

    createEndpoints(this, mainApi, lambdas, allAuthenticatedOptions);
  }
}
