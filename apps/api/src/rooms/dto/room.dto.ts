import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PrizeType } from '../schemas/prize.schema';

export class CreatePrizeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsIn([PrizeType.CASH, PrizeType.MESSAGE])
  type!: PrizeType;

  /** Integer VND. Required and > 0 for CASH, 0 for MESSAGE. */
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  value!: number;

  @IsInt()
  @Min(1)
  @Max(1000)
  quantity!: number;
}

export class CreateRoomDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  totalEnvelopes!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreatePrizeDto)
  prizes!: CreatePrizeDto[];

  @IsOptional()
  @IsBoolean()
  allowPublicResults?: boolean;

  @IsOptional()
  @IsBoolean()
  allowParticipantList?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  maxParticipants?: number;

  /** ISO date string; must be in the future when provided. */
  @IsOptional()
  @IsString()
  expiresAt?: string;
}

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsBoolean()
  allowPublicResults?: boolean;

  @IsOptional()
  @IsBoolean()
  allowParticipantList?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  maxParticipants?: number;

  @IsOptional()
  @IsString()
  expiresAt?: string;
}

export class UpdateRoomStatusDto {
  @IsIn(['ACTIVE', 'CLOSED', 'COMPLETED', 'DRAFT'])
  status!: 'ACTIVE' | 'CLOSED' | 'COMPLETED' | 'DRAFT';
}

export class JoinRoomDto {
  @IsString()
  @Length(1, 40)
  nickname!: string;

  /**
   * Stable client-side device fingerprint. Used to enforce one envelope per
   * device per room. Hash it server-side before storing.
   */
  @IsOptional()
  @IsString()
  @Length(8, 128)
  deviceId?: string;

  /**
   * Human readable device/browser label shown to the host on the dashboard.
   */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  deviceLabel?: string;
}
