/**
 * WebRTC модуль для P2P соединений
 */
import SimplePeer from 'simple-peer';
import WebSocket from 'ws';

class P2PManager {
  constructor(signalServerUrl = 'ws://localhost:3000') {
    this.signalServerUrl = signalServerUrl;
    this.ws = null;
    this.peers = new Map();
    this.localPeerId = null;
  }

  /**
   * Подключение к сигнальному серверу
   */
  connect(localPeerId) {
    this.localPeerId = localPeerId;
    this.ws = new WebSocket(this.signalServerUrl);

    this.ws.on('open', () => {
      console.log('Connected to signal server');
      this.ws.send(JSON.stringify({
        type: 'register',
        peerId: localPeerId
      }));
    });

    this.ws.on('message', (data) => {
      const message = JSON.parse(data);
      this.handleSignalMessage(message);
    });

    this.ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  }

  /**
   * Обработка сигнальных сообщений
   */
  handleSignalMessage(message) {
    switch (message.type) {
      case 'offer':
        this.handleOffer(message);
        break;
      case 'answer':
        this.handleAnswer(message);
        break;
      case 'ice-candidate':
        this.handleIceCandidate(message);
        break;
      case 'peer-connected':
        this.initiateConnection(message.peerId);
        break;
    }
  }

  /**
   * Создание P2P соединения
   */
  createPeer(peerId, initiator = false) {
    const peer = new SimplePeer({
      initiator,
      trickle: true,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' }
        ]
      }
    });

    peer.on('signal', (data) => {
      this.ws.send(JSON.stringify({
        type: initiator ? 'offer' : 'answer',
        from: this.localPeerId,
        to: peerId,
        data
      }));
    });

    peer.on('connect', () => {
      console.log(`Connected to peer: ${peerId}`);
      this.peers.set(peerId, peer);
    });

    peer.on('data', (data) => {
      this.handlePeerData(peerId, data);
    });

    peer.on('error', (error) => {
      console.error(`Peer error for ${peerId}:`, error);
    });

    return peer;
  }

  /**
   * Инициация соединения с пиром
   */
  initiateConnection(peerId) {
    if (!this.peers.has(peerId)) {
      const peer = this.createPeer(peerId, true);
      this.peers.set(peerId, peer);
    }
  }

  /**
   * Обработка offer
   */
  handleOffer(message) {
    const peer = this.createPeer(message.from, false);
    peer.signal(message.data);
  }

  /**
   * Обработка answer
   */
  handleAnswer(message) {
    const peer = this.peers.get(message.from);
    if (peer) {
      peer.signal(message.data);
    }
  }

  /**
   * Обработка ICE candidate
   */
  handleIceCandidate(message) {
    const peer = this.peers.get(message.from);
    if (peer) {
      peer.signal(message.data);
    }
  }

  /**
   * Обработка данных от пира
   */
  handlePeerData(peerId, data) {
    // TODO: Обработка видео данных
    console.log(`Data from ${peerId}:`, data.toString());
  }

  /**
   * Отправка данных пиру
   */
  sendToPeer(peerId, data) {
    const peer = this.peers.get(peerId);
    if (peer && peer.connected) {
      peer.send(data);
    }
  }

  /**
   * Получение списка активных пиров
   */
  getActivePeers() {
    return Array.from(this.peers.keys()).filter(
      peerId => this.peers.get(peerId).connected
    );
  }
}

export default P2PManager;

