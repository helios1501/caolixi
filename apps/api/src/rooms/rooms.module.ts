import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Envelope, EnvelopeSchema } from './schemas/envelope.schema';
import { Participant, ParticipantSchema } from './schemas/participant.schema';
import { Prize, PrizeSchema } from './schemas/prize.schema';
import { Room, RoomSchema } from './schemas/room.schema';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Room.name, schema: RoomSchema },
      { name: Prize.name, schema: PrizeSchema },
      { name: Envelope.name, schema: EnvelopeSchema },
      { name: Participant.name, schema: ParticipantSchema },
    ]),
  ],
  controllers: [RoomsController],
  providers: [RoomsService],
})
export class RoomsModule {}
