import { GetItemCommand, PutItemCommand, UpdateItemCommand, ScanCommand, QueryCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { Company } from '../models/company.schema';
import { CreateCompanyDto, UpdateCompanyDto } from '../dto/company.dto';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_DB_TABLE } from 'cdk-library-shared';
import { BaseTable } from './base-table';
export class CompanyRepository extends BaseTable<Company> {
  
  constructor(){
    super(DEFAULT_DB_TABLE);
  }

  async createCompany(createCompanyDto: CreateCompanyDto): Promise<Company> {
    const companyId = uuidv4();
    const company: Company = {
      id: companyId,
      ...createCompanyDto,
      status: createCompanyDto.status || 'ACTIVE',
      createdAt: createCompanyDto.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const item = {
      PK: `COMPANY#${companyId}`,
      SK: `COMPANY#${companyId}`,
      ...company
    };

    await this.client.send(new PutItemCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Item: marshall(item, { removeUndefinedValues: true }),
      ConditionExpression: 'attribute_not_exists(PK)'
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
    const expressionNames: Record<string, string> = {};
    
    // Filter for companies in single-table design
    filterExpressions.push('begins_with(PK, :company_prefix)');
    expressionValues[':company_prefix'] = 'COMPANY#';
    
    // Add soft delete filter by default
    filterExpressions.push('attribute_not_exists(deletedAt)');
    
    // Add custom filters if provided
    if (options?.filter) {
      Object.entries(options.filter).forEach(([key, value]) => {
        filterExpressions.push(`#${key} = :${key}`);
        expressionValues[`:${key}`] = value;
        expressionNames[`#${key}`] = key;
      });
    }

    const scanParams: any = {
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      FilterExpression: filterExpressions.join(' AND '),
      ExpressionAttributeValues: marshall(expressionValues),
      Limit: options?.limit
    };

    if (Object.keys(expressionNames).length > 0) {
      scanParams.ExpressionAttributeNames = expressionNames;
    }

    if (options?.offset) {
      scanParams.ExclusiveStartKey = marshall({ 
        PK: `COMPANY#${options.offset}`, 
        SK: `COMPANY#${options.offset}` 
      });
    }

    const result = await this.client.send(new ScanCommand(scanParams));
    
    return (result.Items || []).map(item => unmarshall(item)) as Company[];
  }

  async findOne(id: string): Promise<Company | null> {
    const result = await this.client.send(new GetItemCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Key: marshall({ 
        PK: `COMPANY#${id}`, 
        SK: `COMPANY#${id}` 
      })
    }));
    return result.Item ? unmarshall(result.Item) as Company : null;
  }

  async updateCompany(id: string, updateCompanyDto: UpdateCompanyDto): Promise<Company> {
    const result = await this.client.send(new UpdateItemCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Key: marshall({ 
        PK: `COMPANY#${id}`, 
        SK: `COMPANY#${id}` 
      }),
      UpdateExpression: 'set #name = :name, #address = :address, #phone = :phone, #updatedAt = :updatedAt',
      ExpressionAttributeNames: {
        '#name': 'name',
        '#address': 'address',
        '#phone': 'phone',
        '#updatedAt': 'updatedAt'
      },
      ExpressionAttributeValues: marshall({
        ':name': updateCompanyDto.name,
        ':address': updateCompanyDto.address,
        ':phone': updateCompanyDto.phone,
        ':updatedAt': new Date().toISOString()
      }),
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes ? unmarshall(result.Attributes) as Company : {} as Company;
  }

  async remove(id: string): Promise<Company> {
    const result = await this.client.send(new UpdateItemCommand({
      TableName: process.env.COMPANIES_TABLE || DEFAULT_DB_TABLE,
      Key: marshall({ 
        PK: `COMPANY#${id}`, 
        SK: `COMPANY#${id}` 
      }),
      UpdateExpression: 'set #deletedAt = :deletedAt, #status = :status',
      ExpressionAttributeNames: {
        '#deletedAt': 'deletedAt',
        '#status': 'status'
      },
      ExpressionAttributeValues: marshall({
        ':deletedAt': new Date().toISOString(),
        ':status': 'DELETED'
      }),
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes ? unmarshall(result.Attributes) as Company : {} as Company;
  }

  async findByUserId(userId: string): Promise<Array<{ companyId: string; role: string; status: string; joinedAt: string }>> {
    console.log("table"+DEFAULT_DB_TABLE);
    
    const result = await this.client.send(new QueryCommand({
      TableName: DEFAULT_DB_TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: marshall({
        ':pk': `USER#${userId}`,
        ':sk': 'COMPANY#'
      })
    }));
    
    return (result.Items || []).map(item => {
      const unmarshalledItem = unmarshall(item);
      return {
        companyId: unmarshalledItem.SK.replace('COMPANY#', ''),
        role: unmarshalledItem.role,
        status: unmarshalledItem.status,
        joinedAt: unmarshalledItem.joinedAt
      };
    });
  }

  async findManyByIds(ids: string[]): Promise<Company[]> {
    if (ids.length === 0) return [];
    
    // Process in smaller batches to avoid memory issues
    const batchSize = 5;
    const companies: Company[] = [];
    
    for (let i = 0; i < ids.length; i += batchSize) {
      const batch = ids.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async id => {
          try {
            return await this.findOne(id);
          } catch (error) {
            console.error(`Error fetching company ${id}:`, error);
            return null;
          }
        })
      );
      
      companies.push(...batchResults.filter(company => company !== null) as Company[]);
    }
    
    return companies;
  }
}