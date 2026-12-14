import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Crown,
  Link2,
  LogIn,
  LogOut,
  Navigation,
  PlusCircle,
  Send,
  Users,
  X,
} from 'lucide-react';
import { ChapterId, CLASS_DEFS, MultiplayerHudState } from '../game/types';

function formatChapterLocation(chapter: ChapterId, floor: number): string {
  if (chapter === 2) return 'THE MINES';
  if (chapter === 3) return 'FOREST';
  if (chapter === 6) return 'ROOFTOP';
  if (chapter === 7) return 'SEWER';
  if (chapter === 8) return 'MOON';
  return `${floor}F`;
}

interface MultiplayerModalProps {
  multiplayer: MultiplayerHudState;
  currentChapter: ChapterId;
  currentFloor: number;
  onCreateRoom: () => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onChangeName: (name: string) => void;
  onSendChat: (text: string) => void;
  onWarpToPlayer: (playerId: string) => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  multiplayer,
  currentChapter,
  currentFloor,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onChangeName,
  onSendChat,
  onWarpToPlayer,
  onClose,
}) => {
  const [roomInput, setRoomInput] = useState(
    multiplayer.connected && !multiplayer.isHost ? multiplayer.roomId : ''
  );
  const [nameInput, setNameInput] = useState(multiplayer.playerName);
  const [chatInput, setChatInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setNameInput(multiplayer.playerName);
  }, [multiplayer.playerName]);

  useEffect(() => {
    if (multiplayer.connected && !multiplayer.isHost && multiplayer.roomId) {
      setRoomInput(multiplayer.roomId);
    }
  }, [multiplayer.connected, multiplayer.isHost, multiplayer.roomId]);

  const cleanCode = roomInput.replace(/\D/g, '').slice(0, 4);

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanCode.length !== 4 || multiplayer.connecting) return;
    onJoinRoom(cleanCode);
  };

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim()) {
      onChangeName(nameInput.trim());
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatInput.trim();
    if (!txt) return;
    onSendChat(txt);
    setChatInput('');
  };

  const handleCopyCode = async () => {
    if (!multiplayer.roomId) return;
    try {
      await navigator.clipboard.writeText(multiplayer.roomId);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyInvite = async () => {
    if (!multiplayer.roomId) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', multiplayer.roomId);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#07090d]/88 flex items-center justify-center p-4 md:p-6 pointer-events-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#10151c] rounded-xl overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#151c25] flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono-num tracking-wider text-cyan-400">
              PEERJS P2P CO-OP &middot;{' '}
              {multiplayer.connected && multiplayer.roomId
                ? `${multiplayer.isHost ? 'HOST' : 'GUEST'} · ROOM ${multiplayer.roomId}`
                : '다른 컴퓨터 · 다른 네트워크 실시간 연결'}
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5 flex items-center gap-2">
              <Users className="w-5 h-5 text-cyan-400" />
              <span>실시간 온라인 멀티플레이</span>
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-mono-num font-semibold ${
                multiplayer.connected
                  ? 'bg-emerald-500/18 text-emerald-300'
                  : multiplayer.connecting
                    ? 'bg-amber-500/18 text-amber-300'
                    : 'bg-slate-800 text-slate-400'
              }`}
            >
              {multiplayer.connected
                ? `${multiplayer.isHost ? '방장' : '참여'} · ${multiplayer.roomId} · ${multiplayer.players.length + 1}명`
                : multiplayer.connecting
                  ? '연결 중...'
                  : '미연결'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-[#1d2632] hover:bg-[#273242] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Cross-device Serverless Info */}
          <div className="px-3.5 py-2.5 rounded-lg bg-[#0d1822] text-[11px] text-cyan-200/90 leading-relaxed">
            별도 게임 서버 없이 브라우저 WebRTC(PeerJS · STUN/TURN 릴레이)로 PC·모바일 등 서로 다른 기기 및 다른 네트워크(Wi-Fi · LTE/5G) 간 직접 연결됩니다.
          </div>

          {/* Error Banner */}
          {multiplayer.errorMessage && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#2a1318] text-rose-200 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{multiplayer.errorMessage}</span>
            </div>
          )}

          {/* Create Room / Join Room Primary Actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* 방 만들기 */}
            <div className="bg-[#0c1117] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-emerald-400" />
                    <span>방 만들기</span>
                  </span>
                  {multiplayer.connected && multiplayer.isHost && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      열려 있음
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  4자리 숫자 방 코드를 생성해 선생님이나 친구에게 알려주세요.
                </p>
              </div>

              {multiplayer.connected && multiplayer.isHost && multiplayer.roomId ? (
                <div className="space-y-2">
                  <div className="bg-[#132028] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] text-emerald-300/80 font-medium">
                        내 4자리 방 코드
                      </div>
                      <div className="font-mono-num text-2xl font-extrabold tracking-[0.22em] text-emerald-300 leading-tight">
                        {multiplayer.roomId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 text-xs text-emerald-200 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedCode ? '복사됨' : '코드 복사'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={multiplayer.connecting}
                  onClick={onCreateRoom}
                  className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#05140e] text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{multiplayer.connecting ? '방 생성 중...' : '방 만들기'}</span>
                </button>
              )}
            </div>

            {/* 방 들어가기 */}
            <form
              onSubmit={handleRoomSubmit}
              className="bg-[#0c1117] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                  <LogIn className="w-4 h-4 text-amber-400" />
                  <span>방 들어가기</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  상대방 화면에 뜬 4자리 숫자 코드를 입력해 바로 입장하세요.
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={roomInput}
                  onChange={(e) =>
                    setRoomInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="4자리 코드 (예: 4829)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#141c24] font-mono-num text-base font-bold tracking-[0.18em] text-amber-300 placeholder:text-slate-500 placeholder:tracking-normal placeholder:text-xs placeholder:font-normal focus:outline-none focus:ring-1 focus:ring-amber-400/60"
                />
                <button
                  type="submit"
                  disabled={cleanCode.length !== 4 || multiplayer.connecting}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#140d04] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  방 들어가기
                </button>
              </div>
            </form>
          </div>

          {/* Active Room Controls & Nickname */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <form
              onSubmit={handleNameSubmit}
              className="bg-[#0c1117] rounded-lg p-3 space-y-2"
            >
              <label className="block text-[11px] text-slate-400 font-medium">
                내 닉네임 (다른 플레이어 머리 위에 표시)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={18}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-md bg-[#141c24] text-sm text-white focus:outline-none focus:ring-1 focus:ring-cyan-400/60"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-[#071016] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  변경
                </button>
              </div>
            </form>

            <div className="bg-[#0c1117] rounded-lg p-3 flex flex-col justify-between gap-2">
              <div className="text-[11px] text-slate-400 font-medium">
                {multiplayer.connected
                  ? `연결된 방 코드 ${multiplayer.roomId} · 맵/문/서랍/아이템 실시간 동기화`
                  : '같은 방에 입장하면 다른 컴퓨터와도 3D 캐릭터·맵이 실시간 동기화됩니다.'}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {multiplayer.connected && multiplayer.roomId && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="px-3 py-1.5 rounded-md bg-[#17212c] hover:bg-[#1f2c3a] text-xs text-cyan-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedLink ? '초대 링크 복사됨' : '초대 링크 복사'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="px-2.5 py-1.5 rounded-md bg-[#241417] hover:bg-[#321b20] text-xs text-rose-200 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>방 나가기</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Connected Players List */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>현재 방 접속자 ({multiplayer.players.length + 1}명)</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                내 위치: CH{currentChapter} · {formatChapterLocation(currentChapter, currentFloor)}
              </span>
            </div>

            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {/* Local Player Row */}
              <div className="px-3 py-2 rounded-lg bg-[#142029] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                    나
                  </span>
                  {multiplayer.connected && multiplayer.isHost && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      방장
                    </span>
                  )}
                  <span className="text-sm font-bold text-white truncate">
                    {multiplayer.playerName}
                  </span>
                </div>
                <span className="font-mono-num text-xs text-slate-400 shrink-0">
                  CH{currentChapter} · {formatChapterLocation(currentChapter, currentFloor)}
                </span>
              </div>

              {multiplayer.players.length === 0 ? (
                <div className="px-3 py-4 rounded-lg bg-[#0c1117] text-center text-xs text-slate-400">
                  {multiplayer.connected
                    ? `방 코드 ${multiplayer.roomId}에서 다른 플레이어를 기다리는 중입니다.`
                    : '먼저 [방 만들기]를 누르거나, 전달받은 4자리 코드로 [방 들어가기]를 해주세요.'}
                </div>
              ) : (
                multiplayer.players.map((p) => {
                  const cls = CLASS_DEFS[p.classId];
                  const isCreator = p.classId === 'creator';
                  const locText =
                    p.phase === 'lobby'
                      ? '로비'
                      : `CH${p.chapter} · ${formatChapterLocation(p.chapter, p.floor)}`;
                  return (
                    <div
                      key={p.id}
                      className="px-3 py-2 rounded-lg bg-[#0e141b] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isCreator && (
                          <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                        )}
                        <span className="text-sm font-semibold text-white truncate">
                          {p.name}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#151d26]"
                          style={{ color: cls.color }}
                        >
                          {cls.name}
                        </span>
                        {p.phase === 'gameover' && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 text-[10px] font-bold">
                            쓰러짐
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-xs text-slate-300">{locText}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onWarpToPlayer(p.id);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Navigation className="w-3 h-3" />
                          <span>합류</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Room Chat */}
          <div className="bg-[#0c1117] rounded-lg p-3 space-y-2">
            <div className="text-[11px] text-slate-400 font-medium">방 채팅</div>
            <div className="h-28 overflow-y-auto space-y-1 text-xs pr-1">
              {multiplayer.chatMessages.length === 0 ? (
                <div className="text-slate-500 py-2">
                  채팅 메시지가 없습니다. 함께하는 플레이어에게 인사를 보내보세요!
                </div>
              ) : (
                multiplayer.chatMessages.map((m) => (
                  <div key={m.id} className="leading-snug">
                    <span
                      className="font-bold mr-1.5"
                      style={{ color: CLASS_DEFS[m.classId].color }}
                    >
                      {m.classId === 'creator' ? `👑 ${m.name}` : m.name}:
                    </span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleChatSubmit} className="flex gap-2">
              <input
                type="text"
                maxLength={140}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="메시지 입력..."
                className="flex-1 min-w-0 px-3 py-1.5 rounded-md bg-[#141c24] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400/60"
              />
              <button
                type="submit"
                disabled={!multiplayer.connected}
                className="px-3 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-[#071016] text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>전송</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
