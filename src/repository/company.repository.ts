import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, DeleteCommand, ScanCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { Company } from '../models/company.schema';
import { CreateCompanyDto, UpdateCompanyDto } from '../dto/company.dto';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_DB_TABLE } from 'cdk-library-shared';
export class CompanyRepository {
  constructor(private readonly dynamoDb: DynamoDBDocumentClient) {}

  async create(createCompanyDto: CreateCompanyDto): Promise<Company> {
    const company: Company = {
      id: uuidv4(),
      ...createCompanyDto,
      status: createCompanyDto.status || 'ACTIVE',
      createdAt: createCompanyDto.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await this.dynamoDb.send(new PutCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Item: company,
      ConditionExpression: 'attribute_not_exists(id)'
    }));

    return company;
  }

  async findAll(options?: {
    limit?: number;
    offset?: number;
    filter?: Partial<Company>;
  }): Promise<Company[]> {
    const filterExpressions: string[] = [];
    const expressionValues: Record<string, any> = {};
    
    // Add soft delete filter by default
    filterExpressions.push('attribute_not_exists(deletedAt)');
    
    // Add custom filters if provided
    if (options?.filter) {
      Object.entries(options.filter).forEach(([key, value]) => {
        filterExpressions.push(`#${key} = :${key}`);
        expressionValues[`:${key}`] = value;
      });
    }

    const result = await this.dynamoDb.send(new ScanCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      FilterExpression: filterExpressions.join(' AND '),
      ExpressionAttributeValues: expressionValues,
      Limit: options?.limit,
      ExclusiveStartKey: options?.offset ? { id: options.offset } : undefined
    }));
    
    return result.Items as Company[];
  }

  async findOne(id: string): Promise<Company | null> {
    const result = await this.dynamoDb.send(new GetCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Key: { id }
    }));
    return result.Item as Company ?? null;
  }

  async update(id: string, updateCompanyDto: UpdateCompanyDto): Promise<Company> {
    const result = await this.dynamoDb.send(new UpdateCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Key: { id },
      UpdateExpression: 'set #name = :name, #address = :address, #phone = :phone, #updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#name': 'name',
        '#address': 'address',
        '#phone': 'phone',
        '#updatedAt': 'updatedAt'
      },
      ExpressionAttributeValues: {
        ':name': updateCompanyDto.name,
        ':address': updateCompanyDto.address,
        ':phone': updateCompanyDto.phone,
        ':updatedAt': new Date().toISOString()
      },
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes as Company;
  }

  async remove(id: string): Promise<Company> {
    const result = await this.dynamoDb.send(new UpdateCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Key: { id },
      UpdateExpression: 'set #deletedAt = :deletedAt, #status = :status',
      ExpressionAttributeNames: {
        '#deletedAt': 'deletedAt',
        '#status': 'status'
      },
      ExpressionAttributeValues: {
        ':deletedAt': new Date().toISOString(),
        ':status': 'DELETED'
      },
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes as Company;
  }

  async findByUserId(userId: string): Promise<Array<{ companyId: string; role: string; status: string; joinedAt: string }>> {
    const result = await this.dynamoDb.send(new QueryCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: {
        ':pk': `USER#${userId}`,
        ':sk': 'COMPANY#'
      }
    }));
    
    return (result.Items || []).map(item => ({
      companyId: item.SK.replace('COMPANY#', ''),
      role: item.role,
      status: item.status,
      joinedAt: item.joinedAt
    }));
  }
}