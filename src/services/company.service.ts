import { Company, UpdateCompanyDto } from '../models/company.schema';
import { CompanyRepository } from '../repository/company.repository';

export class CompanyService {
  private companyRepository: CompanyRepository;

  constructor() {
    this.companyRepository = new CompanyRepository();
  }

  async create(companyData: Omit<Company, 'id'>): Promise<Company> {
    return this.companyRepository.createCompany({
      ...companyData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE'
    });
  }

  /**
   * Creates a company and automatically assigns the creating user as ADMIN
   */
  async createWithOwner(companyData: Omit<Company, 'id'>, userId: string): Promise<Company> {
    return this.companyRepository.createCompanyWithOwner({
      ...companyData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE'
    }, userId);
  }

  async findAll(pagination?: { limit: number, offset: number }): Promise<Company[]> {
    return this.companyRepository.findAll({
      ...pagination,
      filter: { status: 'ACTIVE' }
    });
  }

  async findOne(id: string): Promise<Company | null> {
    return this.companyRepository.findOne(id);
  }

  async update(id: string, updateData: UpdateCompanyDto): Promise<Company> {
    return this.companyRepository.updateCompany(id, {
      ...updateData,
      updatedAt: new Date().toISOString()
    });
  }

  async remove(id: string): Promise<Company> {
    const company = await this.companyRepository.findOne(id);
    if (!company) {
      throw new Error('Company not found');
    }
    return this.companyRepository.updateCompany(id, {
      status: 'DELETED',
      deletedAt: new Date().toISOString()
    });
  }

  async getUserCompanies(userId: string): Promise<Array<Company & { role: string; joinedAt: string }>> {
    try {
      console.log(`Fetching companies for user: ${userId}`);
      const userCompanyRelations = await this.companyRepository.findByUserId(userId);
      console.log(`Found ${userCompanyRelations.length} user-company relations`);
      
      const activeRelations = userCompanyRelations.filter(relation => relation.status === 'ACTIVE');
      console.log(`Found ${activeRelations.length} active relations`);
      
      const companyIds = activeRelations.map(relation => relation.companyId);
      console.log(`Company IDs: ${companyIds.join(', ')}`);
      
      if (companyIds.length === 0) {
        return [];
      }
      
      const companies = await this.companyRepository.findManyByIds(companyIds);
      console.log(`Found ${companies.length} companies`);
      
      return companies
        .filter(company => company.status === 'ACTIVE')
        .map(company => {
          const relation = activeRelations.find(rel => rel.companyId === company.id);
          return {
            ...company,
            role: relation!.role,
            joinedAt: relation!.joinedAt
          };
        });
    } catch (error) {
      console.error('Error in getUserCompanies:', error);
      throw error;
    }
  }
}