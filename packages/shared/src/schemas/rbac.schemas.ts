import * as z from 'zod';

export const TrainerRoleSchema = z.enum(['VISITOR', 'TRAINER', 'MODERATOR', 'ADMIN']);
export type TrainerRole = z.infer<typeof TrainerRoleSchema>;

export const PermissionScopeSchema = z.enum([
  'pokedex:read',
  'pokedex:write',
  'account:read',
  'account:manage',
  'lab:run',
  'character:read',
  'character:write',
  'devkit:run',
  'ops:audit',
]);
export type PermissionScope = z.infer<typeof PermissionScopeSchema>;

const TRAINER_BASE_SCOPES: readonly PermissionScope[] = [
  'pokedex:read',
  'pokedex:write',
  'account:read',
  'account:manage',
  'lab:run',
  'character:read',
  'character:write',
  'devkit:run',
];

export const ROLE_DEFAULT_SCOPES: Readonly<Record<TrainerRole, readonly PermissionScope[]>> = {
  VISITOR: ['pokedex:read'],
  TRAINER: TRAINER_BASE_SCOPES,
  MODERATOR: [...TRAINER_BASE_SCOPES, 'ops:audit'],
  ADMIN: [...TRAINER_BASE_SCOPES, 'ops:audit'],
};

export function hasRequiredRole(
  currentRole: TrainerRole,
  requiredRoles: readonly TrainerRole[],
): boolean {
  if (requiredRoles.length === 0) {
    return true;
  }
  return requiredRoles.includes(currentRole);
}

export function hasRequiredScopes(
  currentScopes: readonly PermissionScope[],
  requiredScopes: readonly PermissionScope[],
): boolean {
  if (requiredScopes.length === 0) {
    return true;
  }
  return requiredScopes.every((scope) => currentScopes.includes(scope));
}
