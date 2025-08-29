import { RBACService } from './rbac.service';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface UserPermissionCache {
  permissions: string[];
  role: string;
  companyId: string;
}

/**
 * In-memory cache service for RBAC permissions
 * In production, this could be enhanced with Redis or ElastiCache
 */
export class CacheService {
  private static instance: CacheService;
  private cache: Map<string, CacheEntry<any>> = new Map();
  private defaultTTL: number = 5 * 60 * 1000; // 5 minutes
  private rbacService: RBACService;

  constructor() {
    this.rbacService = new RBACService();
    
    // Clean expired entries every 10 minutes
    setInterval(() => {
      this.cleanExpiredEntries();
    }, 10 * 60 * 1000);
  }

  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  /**
   * Generate cache key for user permissions
   */
  private getUserPermissionKey(userId: string, companyId: string): string {
    return `user:${userId}:company:${companyId}:permissions`;
  }

  /**
   * Generate cache key for company members
   */
  private getCompanyMembersKey(companyId: string): string {
    return `company:${companyId}:members`;
  }

  /**
   * Set cache entry with TTL
   */
  private set<T>(key: string, data: T, ttl?: number): void {
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.defaultTTL
    };
    this.cache.set(key, entry);
  }

  /**
   * Get cache entry if not expired
   */
  private get<T>(key: string): T | null {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    
    if (!entry) {
      return null;
    }

    // Check if expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data;
  }

  /**
   * Check if user has permission with caching
   */
  async hasPermission(userId: string, companyId: string, permission: string): Promise<boolean> {
    const cacheKey = this.getUserPermissionKey(userId, companyId);
    let cached = this.get<UserPermissionCache>(cacheKey);

    if (!cached) {
      // Cache miss - fetch from database
      const [permissions, role] = await Promise.all([
        this.rbacService.getUserPermissions(userId, companyId),
        this.rbacService.getUserRole(userId, companyId)
      ]);

      if (!role) {
        return false;
      }

      cached = { permissions, role, companyId };
      this.set(cacheKey, cached);
    }

    return cached.permissions.includes(permission);
  }

  /**
   * Get user permissions with caching
   */
  async getUserPermissions(userId: string, companyId: string): Promise<string[]> {
    const cacheKey = this.getUserPermissionKey(userId, companyId);
    let cached = this.get<UserPermissionCache>(cacheKey);

    if (!cached) {
      // Cache miss - fetch from database
      const [permissions, role] = await Promise.all([
        this.rbacService.getUserPermissions(userId, companyId),
        this.rbacService.getUserRole(userId, companyId)
      ]);

      if (!role) {
        return [];
      }

      cached = { permissions, role, companyId };
      this.set(cacheKey, cached);
    }

    return cached.permissions;
  }

  /**
   * Get user role with caching
   */
  async getUserRole(userId: string, companyId: string): Promise<string | null> {
    const cacheKey = this.getUserPermissionKey(userId, companyId);
    let cached = this.get<UserPermissionCache>(cacheKey);

    if (!cached) {
      // Cache miss - fetch from database
      const [permissions, role] = await Promise.all([
        this.rbacService.getUserPermissions(userId, companyId),
        this.rbacService.getUserRole(userId, companyId)
      ]);

      if (!role) {
        return null;
      }

      cached = { permissions, role, companyId };
      this.set(cacheKey, cached);
    }

    return cached.role;
  }

  /**
   * Get company members with caching
   */
  async getCompanyMembers(companyId: string): Promise<Array<{
    userId: string;
    role: string;
    status: string;
    joinedAt: string;
  }>> {
    const cacheKey = this.getCompanyMembersKey(companyId);
    let cached = this.get<any[]>(cacheKey);

    if (!cached) {
      // Cache miss - fetch from database
      cached = await this.rbacService.getCompanyMembers(companyId);
      this.set(cacheKey, cached, 2 * 60 * 1000); // 2 minutes TTL for member lists
    }

    return cached;
  }

  /**
   * Invalidate user permission cache
   */
  invalidateUserPermissions(userId: string, companyId: string): void {
    const cacheKey = this.getUserPermissionKey(userId, companyId);
    this.cache.delete(cacheKey);
  }

  /**
   * Invalidate company members cache
   */
  invalidateCompanyMembers(companyId: string): void {
    const cacheKey = this.getCompanyMembersKey(companyId);
    this.cache.delete(cacheKey);
  }

  /**
   * Invalidate all cache entries for a company
   */
  invalidateCompanyCache(companyId: string): void {
    const keysToDelete: string[] = [];
    
    for (const key of this.cache.keys()) {
      if (key.includes(`company:${companyId}`)) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Clean expired cache entries
   */
  private cleanExpiredEntries(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.cache.delete(key));
    
    if (keysToDelete.length > 0) {
      console.log(`Cache cleanup: removed ${keysToDelete.length} expired entries`);
    }
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    totalEntries: number;
    hitRate?: number;
    size: number;
  } {
    return {
      totalEntries: this.cache.size,
      size: this.cache.size
    };
  }

  /**
   * Clear all cache entries
   */
  clearAll(): void {
    this.cache.clear();
  }
}