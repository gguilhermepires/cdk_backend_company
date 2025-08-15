import { Company, UpdateCompanyDto } from '../models/company.schema';
import { CompanyRepository } from '../repository/company.repository';

export class CompanyService {
  constructor(private readonly repository: CompanyRepository) {}

  async create(companyData: Omit<Company, 'id'>): Promise<Company> {
    return this.repository.create({
      ...companyData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'ACTIVE'
    });
  }

  async findAll(pagination?: { limit: number, offset: number }): Promise<Company[]> {
    return this.repository.findAll({
      ...pagination,
      filter: { status: 'ACTIVE' }
    });
  }

  async findOne(id: string): Promise<Company | null> {
    return this.repository.findOne(id);
  }

  async update(id: string, updateData: UpdateCompanyDto): Promise<Company> {
    return this.repository.update(id, {
      ...updateData,
      updatedAt: new Date().toISOString()
    });
  }

  async remove(id: string): Promise<Company> {
    const company = await this.repository.findOne(id);
    if (!company) {
      throw new Error('Company not found');
    }
    return this.repository.update(id, {
      status: 'DELETED',
      deletedAt: new Date().toISOString()
    });
  }

  async getUserCompanies(userId: string): Promise<Array<Company & { role: string; joinedAt: string }>> {
    const userCompanyRelations = await this.repository.findByUserId(userId);
    
    const companies = await Promise.all(
      userCompanyRelations
        .filter(relation => relation.status === 'ACTIVE')
        .map(async (relation) => {
          const company = await this.repository.findOne(relation.companyId);
          if (company && company.status === 'ACTIVE') {
            return {
              ...company,
              role: relation.role,
              joinedAt: relation.joinedAt
            };
          }
          return null;
        })
    );
    
    return companies.filter(company => company !== null) as Array<Company & { role: string; joinedAt: string }>;
  }
}