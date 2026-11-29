import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CreateRoomDto, JoinRoomDto, UpdateRoomDto, UpdateRoomStatusDto } from './dto/room.dto';
import { RoomsService } from './rooms.service';

export const HOST_TOKEN_HEADER = 'x-host-token';
export const PARTICIPANT_TOKEN_HEADER = 'x-participant-token';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: CreateRoomDto) {
    return this.roomsService.createRoom(dto);
  }

  @Get(':code')
  getPublic(@Param('code') code: string) {
    return this.roomsService.getPublicRoom(code);
  }

  @Patch(':code')
  update(
    @Param('code') code: string,
    @Body() dto: UpdateRoomDto,
    @Headers(HOST_TOKEN_HEADER) hostToken?: string,
  ) {
    return this.roomsService.updateRoom(code, dto, hostToken);
  }

  @Patch(':code/status')
  updateStatus(
    @Param('code') code: string,
    @Body() dto: UpdateRoomStatusDto,
    @Headers(HOST_TOKEN_HEADER) hostToken?: string,
  ) {
    return this.roomsService.updateStatus(code, dto, hostToken);
  }

  @Get(':code/dashboard')
  dashboard(
    @Param('code') code: string,
    @Headers(HOST_TOKEN_HEADER) hostToken?: string,
  ) {
    return this.roomsService.getDashboard(code, hostToken);
  }

  @Delete(':code')
  remove(
    @Param('code') code: string,
    @Headers(HOST_TOKEN_HEADER) hostToken?: string,
  ) {
    return this.roomsService.deleteRoom(code, hostToken);
  }

  @Post(':code/join')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  join(@Param('code') code: string, @Body() dto: JoinRoomDto) {
    return this.roomsService.joinRoom(code, dto);
  }

  @Get(':code/me')
  me(
    @Param('code') code: string,
    @Headers(PARTICIPANT_TOKEN_HEADER) participantToken?: string,
  ) {
    return this.roomsService.getMyClaim(code, participantToken);
  }

  @Post(':code/reveal')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  reveal(
    @Param('code') code: string,
    @Headers(PARTICIPANT_TOKEN_HEADER) participantToken?: string,
  ) {
    return this.roomsService.reveal(code, participantToken);
  }
}
