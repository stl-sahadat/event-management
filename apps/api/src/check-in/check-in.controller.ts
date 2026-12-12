// Module: Check-in Controller
// Purpose: REST endpoints for gate scanning, offline sync, real-time counters, and event completion
// Key Features: Pass validation, bulk sync intake, live attendance metrics

import { Controller, Post, Get, Body, Param, Req, UseGuards } from '@nestjs/common';
import { CheckInService } from './check-in.service';
import { SyncService } from './sync.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller(['check-in', 'checkin'])
export class CheckInController {
  constructor(
    private readonly checkInService: CheckInService,
    private readonly syncService: SyncService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'check-in-volunteer')
  async create(@Body() data: any) {
    return this.checkInService.create(data);
  }

  @Post('sync')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'check-in-volunteer')
  async sync(@Req() req: any, @Body() data: any) {
    const adminId = req?.user?.userId || 'scanner-volunteer';
    return this.syncService.sync(data, adminId);
  }

  @Get('stats/:eventId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'check-in-volunteer', 'event_manager')
  async getStats(@Param('eventId') eventId: string) {
    return this.checkInService.getStats(eventId);
  }

  @Post(':eventId/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async completeEvent(@Param('eventId') eventId: string, @Body('reportText') reportText?: string) {
    return this.checkInService.completeEvent(eventId, reportText);
  }

  @Post(':eventId/participants/:profileId/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async completeParticipant(
    @Param('eventId') eventId: string,
    @Param('profileId') profileId: string,
  ) {
    return this.checkInService.completeParticipant(eventId, profileId);
  }

  @Post('backfill')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async backfill(@Body() data: any) {
    return this.checkInService.backfillTrainees(data);
  }
}
