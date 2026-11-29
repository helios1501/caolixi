export type RoomStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'CLOSED' | 'EXPIRED';
export type PrizeType = 'CASH' | 'MESSAGE';

export interface PublicRoom {
  roomCode: string;
  name: string;
  description: string;
  status: RoomStatus;
  totalEnvelopes: number;
  claimedEnvelopes: number;
  availableEnvelopes: number;
  settings: {
    allowPublicResults: boolean;
    allowParticipantList: boolean;
  };
  expiresAt: string | null;
  prizes: Array<{
    name: string;
    description: string;
    type: PrizeType;
    quantity: number;
    value: number;
  }>;
}

export interface CreateRoomInput {
  name: string;
  description?: string;
  totalEnvelopes: number;
  prizes: Array<{
    name: string;
    description?: string;
    type: PrizeType;
    value: number;
    quantity: number;
  }>;
  allowPublicResults?: boolean;
  allowParticipantList?: boolean;
  expiresAt?: string;
}

export interface CreatedRoom {
  roomCode: string;
  shareUrl: string;
  hostToken: string;
  room: {
    roomCode: string;
    name: string;
    description: string;
    status: RoomStatus;
    totalEnvelopes: number;
    settings: { allowPublicResults: boolean; allowParticipantList: boolean };
    expiresAt: string | null;
  };
}

export interface JoinResult {
  participantToken: string;
  envelopeNumber: number;
  nickname: string;
  roomCode: string;
}

export interface MyClaim {
  roomCode: string;
  roomName: string;
  nickname: string;
  envelopeNumber: number;
  status: 'CLAIMED' | 'REVEALED';
  revealedAt: string | null;
  /** The prize assigned to this participant's own envelope. */
  prize: {
    name: string;
    description: string;
    type: PrizeType;
    value: number;
  } | null;
}

export interface RevealResult {
  roomCode: string;
  roomName: string;
  envelopeNumber: number;
  prize: {
    name: string;
    description: string;
    type: PrizeType;
    value: number;
  };
  revealedAt: string;
}

export interface Dashboard {
  room: {
    roomCode: string;
    name: string;
    description: string;
    status: RoomStatus;
    totalEnvelopes: number;
    claimedEnvelopes: number;
    availableEnvelopes: number;
    settings: {
      allowPublicResults: boolean;
      allowParticipantList: boolean;
      maxParticipants: number;
    };
    expiresAt: string | null;
    createdAt: string;
  };
  participants: Array<{
    nickname: string;
    deviceLabel: string | null;
    envelopeNumber: number | null;
    status: 'CLAIMED' | 'REVEALED';
    revealedAt: string | null;
    joinedAt: string;
    prize: { name: string; type: PrizeType; value: number } | null;
  }>;
  totals: {
    claimed: number;
    revealed: number;
    cashValue: number;
  };
}
