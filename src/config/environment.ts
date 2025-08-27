/**
 * Environment configuration for the Company Service
 * Centralizes all environment variable access with validation
 */

export class EnvironmentConfig {
  /**
   * JWT Secret for token verification
   * Should be the same across all microservices for interoperability
   */
  static get JWT_SECRET(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required but not set');
    }
    return secret;
  }

  /**
   * DynamoDB table name for companies and related entities
   */
  static get COMPANIES_TABLE(): string {
    const table = process.env.COMPANIES_TABLE;
    if (!table) {
      throw new Error('COMPANIES_TABLE environment variable is required but not set');
    }
    return table;
  }

  /**
   * Node environment (development, production, test)
   */
  static get NODE_ENV(): string {
    return process.env.NODE_ENV || 'development';
  }

  /**
   * Check if running in development mode
   */
  static get isDevelopment(): boolean {
    return this.NODE_ENV === 'development';
  }

  /**
   * Check if running in production mode
   */
  static get isProduction(): boolean {
    return this.NODE_ENV === 'production';
  }

  /**
   * Check if running in test mode
   */
  static get isTest(): boolean {
    return this.NODE_ENV === 'test';
  }

  /**
   * Validate that all required environment variables are set
   * Call this during Lambda cold start to fail fast
   */
  static validateEnvironment(): void {
    try {
      this.JWT_SECRET;
      this.COMPANIES_TABLE;
      console.log('Environment validation passed');
    } catch (error) {
      console.error('Environment validation failed:', error);
      throw error;
    }
  }
}