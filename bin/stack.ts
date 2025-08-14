#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { ApiCompanyStack } from '../stacks/api-company';

const app = new cdk.App();
new ApiCompanyStack(app, 'ApiCompanyStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.AWS_REGION,
  },
});