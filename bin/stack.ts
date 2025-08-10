#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { ApiPaymentStack } from '../stacks/api-payment';

const app = new cdk.App();
new ApiPaymentStack(app, 'ApiPaymentStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.AWS_REGION,
  },
});