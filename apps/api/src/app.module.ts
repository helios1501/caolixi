import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { resolve } from 'node:path';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { buildMongoUri, describeMongoTarget, type MongoEnv } from './config/mongo.config';
import { HealthModule } from './health/health.module';
import { RoomsModule } from './rooms/rooms.module';

/**
 * Env files are resolved relative to the API package root so the app finds
 * them no matter which directory the process was started from.
 * `.env.local` is listed first: Nest loads files in order and keeps the
 * first value it finds, so local overrides win over the shared defaults.
 */
const API_ROOT = resolve(__dirname, '..');
const ENV_FILES = [resolve(API_ROOT, '.env.local'), resolve(API_ROOT, '.env')];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ENV_FILES }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const env: MongoEnv = {
          MONGODB_URI: config.get<string>('MONGODB_URI'),
          MONGODB_USERNAME: config.get<string>('MONGODB_USERNAME'),
          MONGODB_PASSWORD: config.get<string>('MONGODB_PASSWORD'),
          MONGODB_HOST: config.get<string>('MONGODB_HOST'),
          MONGODB_PORT: config.get<string>('MONGODB_PORT'),
          MONGODB_DATABASE: config.get<string>('MONGODB_DATABASE'),
          MONGODB_PROTOCOL: config.get<string>('MONGODB_PROTOCOL'),
          MONGODB_OPTIONS: config.get<string>('MONGODB_OPTIONS'),
          MONGODB_AUTH_SOURCE: config.get<string>('MONGODB_AUTH_SOURCE'),
        };
        const uri = buildMongoUri(env);
        // eslint-disable-next-line no-console
        console.log(`[config] MongoDB target: ${describeMongoTarget(env)}`);
        return { uri, autoIndex: true };
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    HealthModule,
    RoomsModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
