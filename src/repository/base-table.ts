// dynamodb.ts

import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  DeleteItemCommand,
  QueryCommand,
  ScanCommand,
  BatchWriteItemCommand,
  TransactWriteItemsCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';

import { DEFAULT_DB_REGION_US_EAST_1 } from "cdk-library-shared"
/**
 * Interface para a configuração do DynamoDB, incluindo opções para o cliente.
 */


/**
 * Interface para os filtros usados em operações de query/scan.
 */
interface ConnectingFilterExpression {
  filters: any; // Objeto de filtros
  operator?: 'AND' | 'OR'; // Operador lógico para combinar filtros
  containsKeys?: string[]; // Chaves para as quais verificar "contains"
}

/**
 * Classe base para interagir com tabelas do DynamoDB.
 * Fornece métodos genéricos para operações CRUD e transacionais.
 */
export class BaseTable<T extends object, K extends object = Partial<T>> {
  protected client: DynamoDBClient;
  protected tableName: string;

  /**
   * Construtor da classe BaseTable.
   * @param config A configuração para a tabela e o cliente DynamoDB.
   */
  constructor(tableName: string) {
    this.tableName = tableName;

    // Configura o cliente DynamoDB para ambiente local (DynamoDB Local) ou AWS padrão
    const clientConfig =
      process.env.NODE_ENV === 'test'
        ? {
            region: process.env.AWS_REGION,
          }
        : {
            region:DEFAULT_DB_REGION_US_EAST_1
          };

    this.client = new DynamoDBClient(clientConfig);
  }

  // --- Operações CRUD Básicas ---

  /**
   * Cria um novo item na tabela.
   * @param item O item a ser criado.
   * @returns Uma Promise que resolve quando o item é criado.
   */
  public async create(item: T): Promise<void> {
    const params = {
      TableName: this.tableName,
      Item: marshall(item, { removeUndefinedValues: true }),
    };
    await this.client.send(new PutItemCommand(params));
  }

  /**
   * Atualiza um item existente na tabela.
   * @param key A chave do item a ser atualizado.
   * @param item Os atributos do item a serem atualizados (parcial).
   * @param options Opções adicionais, como remover valores indefinidos.
   * @returns Uma Promise que resolve quando o item é atualizado.
   */
  public async update(
    key: K,
    item: Partial<T>,
    options?: { removeUndefinedValues?: boolean }
  ): Promise<void> {
    const { removeUndefinedValues = false } = options || {};

    let updateExpression = 'SET ';
    const expressionAttributeNames: { [key: string]: string } = {};
    const expressionAttributeValues: { [key: string]: any } = {};
    const filteredItem = Object.keys(item).reduce((acc: any, attr: string) => {
      if (item[attr as keyof Partial<T>] !== undefined) {
        acc[attr] = item[attr as keyof Partial<T>];
      }
      return acc;
    }, {});

    Object.keys(filteredItem).forEach((attr, index) => {
      const value = filteredItem[attr as keyof Partial<T>];
      const attrNameKey = `#attr${index}`;
      const attrValueKey = `:value${index}`;

      updateExpression += `${attrNameKey} = ${attrValueKey}${index < Object.keys(filteredItem).length - 1 ? ', ' : ''}`;
      expressionAttributeNames[attrNameKey] = attr;
      expressionAttributeValues[attrValueKey] = marshall(value, {
        removeUndefinedValues: removeUndefinedValues,
      });
    });

    const params = {
      TableName: this.tableName,
      Key: marshall(key),
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'UPDATED_NEW' as const,
    };

    try {
      await this.client.send(new UpdateItemCommand(params));
    } catch (error: any) {
      console.error('Error updating service:', error);
      throw new Error('Error updating service, please try again.');
    }
  }

  /**
   * Obtém um item da tabela pela sua chave.
   * @param key A chave do item.
   * @returns Uma Promise que resolve com o item encontrado ou undefined se não for encontrado.
   */
  public async get(key: K): Promise<T | undefined> {
    const params = {
      TableName: this.tableName,
      Key: marshall(key),
    };

    const result = await this.client.send(new GetItemCommand(params));
    if (result.Item) {
      return unmarshall(result.Item) as T;
    }
    return undefined;
  }

  /**
   * Consulta itens na tabela usando uma QueryExpression.
   * @param params Parâmetros da query.
   * @returns Uma Promise que resolve com a lista de itens encontrados.
   */
  public async query(params: any): Promise<T[]> {
    const result = await this.client.send(new QueryCommand(params));
    if (result.Items) {
      return result.Items.map((item) => unmarshall(item) as T);
    }
    return [];
  }

  /**
   * Escaneia a tabela para obter itens.
   * @param params Parâmetros do scan.
   * @returns Uma Promise que resolve com a lista de itens encontrados.
   */
  public async scan(params: any): Promise<T[]> {
    const result = await this.client.send(new ScanCommand(params));
    if (result.Items) {
      return result.Items.map((item) => unmarshall(item) as T);
    }
    return [];
  }

  /**
   * Deleta um item da tabela pela sua chave.
   * @param key A chave do item a ser deletado.
   * @returns Uma Promise que resolve quando o item é deletado.
   */
  public async delete(key: K): Promise<void> {
    const params = {
      TableName: this.tableName,
      Key: marshall(key),
    };
    try {
      const response = await this.client.send(new DeleteItemCommand(params));
      if (response.$metadata.httpStatusCode !== 200) {
        throw new Error('Error deleting service.');
      }
    } catch (error: any) {
      console.error('Error deleting service:', error);
      throw new Error('Error deleting service, please try again.');
    }
  }

  // --- Operações de Lote e Transacionais ---

  /**
   * Deleta todos os itens da tabela.
   * Use com cautela!
   * @returns Uma Promise que resolve quando todos os itens são deletados.
   */
  public async deleteAll(): Promise<void> {
    const scanParams = {
      TableName: this.tableName,
    };
    const result = await this.client.send(new ScanCommand(scanParams));
    if (result.Items && result.Items.length > 0) {
      const itemKeys = result.Items.map((item) => unmarshall(item) as K);

      // Divide em lotes de 25 para BatchWriteItem
      const batchSize = 25;
      for (let i = 0; i < itemKeys.length; i += batchSize) {
        const batch = itemKeys.slice(i, i + batchSize);
        const deleteRequests = batch.map((key) => ({
          DeleteRequest: {
            Key: marshall(key),
          },
        }));

        const params = {
          RequestItems: {
            [this.tableName]: deleteRequests,
          },
        };
        await this.client.send(new BatchWriteItemCommand(params));
      }
    }
  }

  /**
   * Cria múltiplos itens na tabela em lote.
   * @param items Os itens a serem criados.
   * @returns Uma Promise que resolve quando os itens são criados.
   */
  public async batchCreateItems(items: T[]): Promise<void> {
    const batchSize = 25;
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      const putRequests = batch.map((item) => ({
        PutRequest: {
          Item: marshall(item, { removeUndefinedValues: true }),
        },
      }));

      const params = {
        RequestItems: {
          [this.tableName]: putRequests,
        },
      };

      await this.client.send(new BatchWriteItemCommand(params));
    }
  }

  /**
   * Executa uma transação no DynamoDB.
   * @param transactItems Uma lista de operações transacionais.
   * @returns Uma Promise que resolve quando a transação é concluída.
   */
  public async executeTransaction(transactItems: any[]): Promise<void> {
    const params = {
      TransactItems: transactItems,
    };

    try {
      await this.client.send(new TransactWriteItemsCommand(params));
    } catch (error: any) {
      // Erro mais amigável para transações
      const errorMessage = error.message || 'Transaction failed.';
      throw new Error(`Transaction failed: ${errorMessage}`);
    }
  }

  // --- Funções Auxiliares (Baseadas nos trechos visíveis) ---

  /**
   * Cria um objeto de operação de Put para ser usado em transações.
   * @param item O item a ser adicionado.
   * @param conditionExpression Uma expressão de condição opcional.
   * @param expressionAttributeValues Valores de atributos para a expressão de condição.
   * @returns Um objeto TransactionPutItem.
   */
  public createTransactPutItem(
    item: T,
    conditionExpression?: string,
    expressionAttributeValues?: Record<string, any>
  ): { Put: { TableName: string; Item: any; ConditionExpression?: string; ExpressionAttributeValues?: any } } {
    const putItem: any = {
      TableName: this.tableName,
      Item: marshall(item, { removeUndefinedValues: true }),
    };

    if (conditionExpression) {
      putItem.ConditionExpression = conditionExpression;
    }
    if (expressionAttributeValues) {
      putItem.ExpressionAttributeValues = marshall(expressionAttributeValues, {
        removeUndefinedValues: true,
      });
    }
    return { Put: putItem };
  }

  /**
   * Cria um objeto de operação de Update para ser usado em transações.
   * @param itemKey A chave do item a ser atualizado.
   * @param updateExpression A expressão de atualização.
   * @param expressionAttributeNames Nomes de atributos para a expressão de atualização.
   * @param expressionAttributeValues Valores de atributos para a expressão de atualização.
   * @param conditionExpression Uma expressão de condição opcional.
   * @returns Um objeto TransactionUpdateItem.
   */
  public createTransactUpdateItem(
    itemKey: K,
    updateExpression: string,
    expressionAttributeNames: Record<string, string>,
    expressionAttributeValues: Record<string, any>,
    conditionExpression?: string
  ): {
    Update: {
      TableName: string;
      Key: any;
      UpdateExpression: string;
      ExpressionAttributeNames: Record<string, string>;
      ExpressionAttributeValues: any;
      ConditionExpression?: string;
    };
  } {
    const updateItem: any = {
      TableName: this.tableName,
      Key: marshall(itemKey),
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: marshall(expressionAttributeValues, {
        removeUndefinedValues: true,
      }),
    };

    if (conditionExpression) {
      updateItem.ConditionExpression = conditionExpression;
    }
    return { Update: updateItem };
  }

  /**
   * Cria um objeto de operação de Delete para ser usado em transações.
   * @param itemKey A chave do item a ser deletado.
   * @param conditionExpression Uma expressão de condição opcional.
   * @returns Um objeto TransactionDeleteItem.
   */
  public createTransactDeleteItem(
    itemKey: K,
    conditionExpression?: string
  ): { Delete: { TableName: string; Key: any; ConditionExpression?: string } } {
    const deleteItem: any = {
      TableName: this.tableName,
      Key: marshall(itemKey),
    };

    if (conditionExpression) {
      deleteItem.ConditionExpression = conditionExpression;
    }
    return { Delete: deleteItem };
  }

  /**
   * Constrói uma FilterExpression com base nos filtros fornecidos.
   * @param options Opções de filtro, incluindo filtros, operador e chaves para "contains".
   * @returns Uma string de FilterExpression ou undefined.
   */
  protected connectingFilterExpression(options: ConnectingFilterExpression): string | undefined {
    const { filters, operator = 'AND', containsKeys = [] } = options;
    if (!filters || Object.keys(filters).length === 0) {
      return undefined;
    }

    const expressions: string[] = [];
    Object.keys(filters).forEach((key) => {
      const value = filters[key];
      if (value !== undefined) {
        if (containsKeys.includes(key)) {
          // Exemplo de como lidar com 'contains'
          expressions.push(`contains(#${key}, :${key})`);
        } else {
          expressions.push(`#${key} = :${key}`);
        }
      }
    });

    if (expressions.length === 0) {
      return undefined;
    }
    return expressions.join(` ${operator} `);
  }

  /**
   * Função auxiliar para transformar valores para ExpressionAttributeValues.
   * (Este é um exemplo simplificado baseado nos trechos, a lógica completa pode ser mais complexa)
   * @param obj O objeto com os valores a serem transformados.
   * @returns O objeto com os valores transformados.
   */
  protected transformExpressionAttributeValues(obj: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        // Exemplo: Simplesmente copia, mas poderia ter lógica de formatação/conversão
        result[`:${key}`] = obj[key];
      }
    }
    return result;
  }
}