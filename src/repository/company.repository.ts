import { GetItemCommand, PutItemCommand, UpdateItemCommand, ScanCommand, QueryCommand, TransactWriteItemsCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { Company } from '../models/company.schema';
import { CreateCompanyDto, UpdateCompanyDto } from '../dto/company.dto';
import { CreateUserCompanyAssociationDto } from '../models/user-company.schema';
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

  /**
   * Creates a company and automatically assigns the creating user as ADMIN
   */
  async createCompanyWithOwner(createCompanyDto: CreateCompanyDto, userId: string): Promise<Company> {
    const companyId = uuidv4();
    const now = new Date().toISOString();
    
    const company: Company = {
      id: companyId,
      ...createCompanyDto,
      status: createCompanyDto.status || 'ACTIVE',
      createdAt: createCompanyDto.createdAt || now,
      updatedAt: now
    };

    // Prepare company item
    const companyItem = {
      PK: `COMPANY#${companyId}`,
      SK: `COMPANY#${companyId}`,
      ...company
    };

    // Prepare company-user association (PK: COMPANY#{companyId}, SK: USER#{userId})
    const companyUserAssociation = {
      PK: `COMPANY#${companyId}`,
      SK: `USER#${userId}`,
      userId: userId,
      companyId: companyId,
      role: 'OWNER',
      status: 'ACTIVE',
      joinedAt: now,
      createdAt: now,
      updatedAt: now
    };

    // Prepare user-company membership (PK: USER#{userId}, SK: COMPANY#{companyId})
    const userCompanyMembership = {
      PK: `USER#${userId}`,
      SK: `COMPANY#${companyId}`,
      userId: userId,
      companyId: companyId,
      role: 'OWNER',
      status: 'ACTIVE',
      joinedAt: now,
      createdAt: now,
      updatedAt: now
    };

    // Use transaction to ensure all items are created atomically
    await this.client.send(new TransactWriteItemsCommand({
      TransactItems: [
        {
          Put: {
            TableName: DEFAULT_DB_TABLE,
            Item: marshall(companyItem, { removeUndefinedValues: true }),
            ConditionExpression: 'attribute_not_exists(PK)'
          }
        },
        {
          Put: {
            TableName: DEFAULT_DB_TABLE,
            Item: marshall(companyUserAssociation, { removeUndefinedValues: true }),
            ConditionExpression: 'attribute_not_exists(PK)'
          }
        },
        {
          Put: {
            TableName: DEFAULT_DB_TABLE,
            Item: marshall(userCompanyMembership, { removeUndefinedValues: true }),
            ConditionExpression: 'attribute_not_exists(PK)'
          }
        }
      ]
    }));

    return company;
  }

  /**
   * Creates a user-company association
   */
  async createUserCompanyAssociation(association: CreateUserCompanyAssociationDto): Promise<void> {
    const now = new Date().toISOString();
    
    // Create company-user association (PK: COMPANY#{companyId}, SK: USER#{userId})
    const companyUserAssociation = {
      PK: `COMPANY#${association.companyId}`,
      SK: `USER#${association.userId}`,
      userId: association.userId,
      companyId: association.companyId,
      role: association.role || 'ADMIN',
      status: association.status || 'ACTIVE',
      joinedAt: now,
      createdAt: now,
      updatedAt: now
    };

    // Create user-company membership (PK: USER#{userId}, SK: COMPANY#{companyId})
    const userCompanyMembership = {
      PK: `USER#${association.userId}`,
      SK: `COMPANY#${association.companyId}`,
      userId: association.userId,
      companyId: association.companyId,
      role: association.role || 'ADMIN',
      status: association.status || 'ACTIVE',
      joinedAt: now,
      createdAt: now,
      updatedAt: now
    };

    // Use transaction to ensure both records are created atomically
    await this.client.send(new TransactWriteItemsCommand({
      TransactItems: [
        {
          Put: {
            TableName: DEFAULT_DB_TABLE,
            Item: marshall(companyUserAssociation, { removeUndefinedValues: true }),
            ConditionExpression: 'attribute_not_exists(PK)'
          }
        },
        {
          Put: {
            TableName: DEFAULT_DB_TABLE,
            Item: marshall(userCompanyMembership, { removeUndefinedValues: true }),
            ConditionExpression: 'attribute_not_exists(PK)'
          }
        }
      ]
    }));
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

  /**
   * Get all members of a company
   */
  async getCompanyMembers(companyId: string): Promise<Array<{
    userId: string;
    role: string;
    status: string;
    joinedAt: string;
  }>> {
    const result = await this.client.send(new QueryCommand({
      TableName: DEFAULT_DB_TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: marshall({
        ':pk': `COMPANY#${companyId}`,
        ':sk': 'USER#'
      })
    }));
    
    return (result.Items || []).map(item => {
      const unmarshalledItem = unmarshall(item);
      return {
        userId: unmarshalledItem.SK.replace('USER#', ''),
        role: unmarshalledItem.role,
        status: unmarshalledItem.status,
        joinedAt: unmarshalledItem.joinedAt
      };
    });
  }

  /**
   * Update user role in company
   */
  async updateUserRole(userId: string, companyId: string, newRole: string): Promise<void> {
    const now = new Date().toISOString();

    // Update both directions of the relationship atomically
    await this.client.send(new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `COMPANY#${companyId}`,
              SK: `USER#${userId}`
            }),
            UpdateExpression: 'SET #role = :role, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#role': 'role',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':role': newRole,
              ':updatedAt': now
            }),
            ConditionExpression: 'attribute_exists(PK)'
          }
        },
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `USER#${userId}`,
              SK: `COMPANY#${companyId}`
            }),
            UpdateExpression: 'SET #role = :role, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#role': 'role',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':role': newRole,
              ':updatedAt': now
            }),
            ConditionExpression: 'attribute_exists(PK)'
          }
        }
      ]
    }));
  }

  /**
   * Remove user from company
   */
  async removeUserFromCompany(userId: string, companyId: string): Promise<void> {
    const now = new Date().toISOString();

    // Soft delete both directions of the relationship
    await this.client.send(new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `COMPANY#${companyId}`,
              SK: `USER#${userId}`
            }),
            UpdateExpression: 'SET #status = :status, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#status': 'status',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':status': 'DELETED',
              ':updatedAt': now
            }),
            ConditionExpression: 'attribute_exists(PK)'
          }
        },
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `USER#${userId}`,
              SK: `COMPANY#${companyId}`
            }),
            UpdateExpression: 'SET #status = :status, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#status': 'status',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':status': 'DELETED',
              ':updatedAt': now
            }),
            ConditionExpression: 'attribute_exists(PK)'
          }
        }
      ]
    }));
  }

  /**
   * Transfer company ownership
   */
  async transferOwnership(companyId: string, currentOwnerId: string, newOwnerId: string): Promise<void> {
    const now = new Date().toISOString();

    // Atomic transaction to demote current owner to ADMIN and promote new owner
    await this.client.send(new TransactWriteItemsCommand({
      TransactItems: [
        // Update current owner to ADMIN in both directions
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `COMPANY#${companyId}`,
              SK: `USER#${currentOwnerId}`
            }),
            UpdateExpression: 'SET #role = :adminRole, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#role': 'role',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':adminRole': 'ADMIN',
              ':updatedAt': now
            }),
            ConditionExpression: 'attribute_exists(PK) AND #role = :ownerRole',
            ExpressionAttributeNames: {
              '#role': 'role'
            },
            ExpressionAttributeValues: marshall({
              ':ownerRole': 'OWNER',
              ':adminRole': 'ADMIN',
              ':updatedAt': now
            })
          }
        },
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `USER#${currentOwnerId}`,
              SK: `COMPANY#${companyId}`
            }),
            UpdateExpression: 'SET #role = :adminRole, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#role': 'role',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':adminRole': 'ADMIN',
              ':updatedAt': now
            })
          }
        },
        // Update new owner to OWNER in both directions
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `COMPANY#${companyId}`,
              SK: `USER#${newOwnerId}`
            }),
            UpdateExpression: 'SET #role = :ownerRole, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#role': 'role',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':ownerRole': 'OWNER',
              ':updatedAt': now
            }),
            ConditionExpression: 'attribute_exists(PK)'
          }
        },
        {
          Update: {
            TableName: DEFAULT_DB_TABLE,
            Key: marshall({
              PK: `USER#${newOwnerId}`,
              SK: `COMPANY#${companyId}`
            }),
            UpdateExpression: 'SET #role = :ownerRole, #updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#role': 'role',
              '#updatedAt': 'updatedAt'
            },
            ExpressionAttributeValues: marshall({
              ':ownerRole': 'OWNER',
              ':updatedAt': now
            })
          }
        }
      ]
    }));
  }

  /**
   * Create invitation record
   */
  async createInvitation(invitation: any): Promise<void> {
    const item = {
      PK: `INVITATION#${invitation.token}`,
      SK: `INVITATION#${invitation.token}`,
      ...invitation
    };

    await this.client.send(new PutItemCommand({
      TableName: DEFAULT_DB_TABLE,
      Item: marshall(item, { removeUndefinedValues: true }),
      ConditionExpression: 'attribute_not_exists(PK)'
    }));
  }

  /**
   * Find invitation by token
   */
  async findInvitationByToken(token: string): Promise<any | null> {
    const result = await this.client.send(new GetItemCommand({
      TableName: DEFAULT_DB_TABLE,
      Key: marshall({
        PK: `INVITATION#${token}`,
        SK: `INVITATION#${token}`
      })
    }));
    
    return result.Item ? unmarshall(result.Item) : null;
  }

  /**
   * Update invitation status
   */
  async updateInvitationStatus(invitationId: string, status: string, acceptedAt?: string): Promise<void> {
    const updateExpression = acceptedAt 
      ? 'SET #status = :status, #acceptedAt = :acceptedAt, #updatedAt = :updatedAt'
      : 'SET #status = :status, #updatedAt = :updatedAt';
    
    const expressionAttributeNames: any = {
      '#status': 'status',
      '#updatedAt': 'updatedAt'
    };
    
    const expressionAttributeValues: any = {
      ':status': status,
      ':updatedAt': new Date().toISOString()
    };

    if (acceptedAt) {
      expressionAttributeNames['#acceptedAt'] = 'acceptedAt';
      expressionAttributeValues[':acceptedAt'] = acceptedAt;
    }

    await this.client.send(new UpdateItemCommand({
      TableName: DEFAULT_DB_TABLE,
      Key: marshall({
        PK: `INVITATION#${invitationId}`,
        SK: `INVITATION#${invitationId}`
      }),
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: marshall(expressionAttributeValues)
    }));
  }

  /**
   * Create audit log entry
   */
  async createAuditLog(auditLog: any): Promise<void> {
    const item = {
      PK: `COMPANY#${auditLog.companyId}`,
      SK: `AUDIT#${auditLog.timestamp}#${auditLog.id}`,
      GSI1PK: `AUDIT#${auditLog.companyId}`,
      GSI1SK: `${auditLog.timestamp}`,
      ...auditLog
    };

    await this.client.send(new PutItemCommand({
      TableName: DEFAULT_DB_TABLE,
      Item: marshall(item, { removeUndefinedValues: true })
    }));
  }

  /**
   * Get audit logs for a company with filtering and pagination
   */
  async getAuditLogs(query: any): Promise<{
    items: any[];
    lastEvaluatedKey?: string;
    count: number;
  }> {
    const { companyId, limit, startKey, action, resourceType, userId, fromDate, toDate } = query;

    let keyConditionExpression = 'PK = :pk AND begins_with(SK, :sk)';
    const expressionAttributeValues: any = {
      ':pk': `COMPANY#${companyId}`,
      ':sk': 'AUDIT#'
    };

    const filterExpressions: string[] = [];
    
    if (action) {
      filterExpressions.push('#action = :action');
      expressionAttributeValues[':action'] = action;
    }

    if (resourceType) {
      filterExpressions.push('resourceType = :resourceType');
      expressionAttributeValues[':resourceType'] = resourceType;
    }

    if (userId) {
      filterExpressions.push('userId = :userId');
      expressionAttributeValues[':userId'] = userId;
    }

    if (fromDate) {
      filterExpressions.push('#timestamp >= :fromDate');
      expressionAttributeValues[':fromDate'] = fromDate;
    }

    if (toDate) {
      filterExpressions.push('#timestamp <= :toDate');
      expressionAttributeValues[':toDate'] = toDate;
    }

    const queryParams: any = {
      TableName: DEFAULT_DB_TABLE,
      KeyConditionExpression: keyConditionExpression,
      ExpressionAttributeValues: marshall(expressionAttributeValues),
      ScanIndexForward: false, // Sort by timestamp descending (newest first)
      Limit: limit
    };

    if (filterExpressions.length > 0) {
      queryParams.FilterExpression = filterExpressions.join(' AND ');
      queryParams.ExpressionAttributeNames = {
        '#action': 'action',
        '#timestamp': 'timestamp'
      };
    }

    if (startKey) {
      queryParams.ExclusiveStartKey = marshall(JSON.parse(Buffer.from(startKey, 'base64').toString()));
    }

    const result = await this.client.send(new QueryCommand(queryParams));
    
    const items = (result.Items || []).map(item => unmarshall(item));
    const lastEvaluatedKey = result.LastEvaluatedKey 
      ? Buffer.from(JSON.stringify(unmarshall(result.LastEvaluatedKey))).toString('base64')
      : undefined;

    return {
      items,
      lastEvaluatedKey,
      count: items.length
    };
  }
}