import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AdminUsersService } from "./admin-users.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";
import { Roles } from "./roles.decorator";
import {
  ChangeAdminRoleDto,
  ChangeAdminStatusDto,
  CreateAdminUserDto,
} from "./dto/admin-users.dto";

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  private getActor(req: any) {
    return {
      id: req.user?.userId || req.user?.id || "system",
      email: req.user?.email || "unknown",
      role: req.user?.role || "admin",
    };
  }

  @Roles("super_admin", "admin")
  @Get(["admin/users", "auth/admin/users"])
  listUsers() {
    return this.adminUsersService.listUsers();
  }

  @Roles("super_admin")
  @Post(["admin/users", "auth/admin/users"])
  createUser(@Body() dto: CreateAdminUserDto, @Req() req: any) {
    return this.adminUsersService.createUser(dto, this.getActor(req));
  }

  @Roles("super_admin")
  @Patch(["admin/users/:id/role", "auth/admin/users/:id/role"])
  changeRole(
    @Param("id") id: string,
    @Body() dto: ChangeAdminRoleDto,
    @Req() req: any,
  ) {
    return this.adminUsersService.changeRole(id, dto.role, this.getActor(req));
  }

  @Roles("super_admin", "admin")
  @Patch(["admin/users/:id/status", "auth/admin/users/:id/status"])
  setStatus(
    @Param("id") id: string,
    @Body() dto: ChangeAdminStatusDto,
    @Req() req: any,
  ) {
    return this.adminUsersService.setStatus(
      id,
      dto.isActive,
      this.getActor(req),
    );
  }

  @Roles("super_admin", "admin")
  @Post(["admin/users/:id/unlock", "auth/admin/users/:id/unlock"])
  unlockUser(@Param("id") id: string, @Req() req: any) {
    return this.adminUsersService.unlockUser(id, this.getActor(req));
  }

  @Roles("super_admin", "admin")
  @Post(["admin/users/:id/reset-totp", "auth/admin/users/:id/reset-totp"])
  resetTotp(@Param("id") id: string, @Req() req: any) {
    return this.adminUsersService.resetTotp(id, this.getActor(req));
  }

  @Roles("super_admin", "admin")
  @Post(["admin/users/:id/force-logout", "auth/admin/users/:id/force-logout"])
  forceLogout(@Param("id") id: string, @Req() req: any) {
    return this.adminUsersService.forceLogout(id, this.getActor(req));
  }
}
