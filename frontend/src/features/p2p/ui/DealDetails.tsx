'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { P2PDeal, P2PChat, P2PMessage } from '../types';
import { p2pService } from '../api/p2pService';
import { formatBalance } from '@/shared/utils/formatBalance';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { getSocket } from '@/shared/api/socket';
import { DealInfoSection } from './components/DealInfoSection';
import { DealChatList } from './components/DealChatList';
import { DealChatSection } from './components/DealChatSection';
import { DealReviewsSection } from './components/DealReviewsSection';
import { DealModals } from './components/DealModals';
import { useSearch } from '@/features/search/context/SearchContext';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { MobileSearch } from '@/features/search/ui/MobileSearch';
import Link from 'next/link';

interface DealDetailsProps {
  deal: P2PDeal;
  onBack: () => void;
  userId: string;
}

const GLASS = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
};

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => {
    const el = e.currentTarget as HTMLElement;
    setTimeout(() => { el.style.boxShadow = 'none'; }, 1000);
  },
};

export function DealDetails({ deal, onBack, userId }: DealDetailsProps) {
  const { t } = useTranslation();
  const { isSearchOpen } = useSearch();
  const { balance, loadBalance } = usePointsStore();

  useEffect(() => {
    loadBalance();
  }, [loadBalance]);
  const [chat, setChat] = useState<P2PChat | null>(null);
  const [chats, setChats] = useState<P2PChat[]>([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [transferringPoints, setTransferringPoints] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
  const [confirmMessage, setConfirmMessage] = useState('');
  const [reviews, setReviews] = useState<Array<{ id: string; reviewerId: string; reviewerUsername?: string; reviewedUserId?: string; reviewedUsername?: string; rating: 'positive' | 'negative'; comment?: string }>>([]);
  const [dealStatus, setDealStatus] = useState<'trading' | 'in_progress' | 'completed' | 'cancelled'>(deal.status);
  const [currentDeal, setCurrentDeal] = useState<P2PDeal>(deal);
  
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState<'positive' | 'negative' | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [isImportantAction, setIsImportantAction] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState<string | undefined>(undefined);
  const [transferAmount, setTransferAmount] = useState<number | null>(null);
  const [transferQuantity, setTransferQuantity] = useState<number | null>(null);

  // Инициализируем значения при изменении deal
  useEffect(() => {
    if (transferAmount === null) {
      setTransferAmount(deal.price * deal.quantity);
    }
  }, [deal.price, deal.quantity]);

  useEffect(() => {
    if (transferQuantity === null) {
      setTransferQuantity(deal.quantity);
    }
  }, [deal.quantity]);

  const isDealCreator = (deal.type === 'buy' && deal.buyerId === userId) || 
                        (deal.type === 'sell' && deal.sellerId === userId);
  
  const isSeller = chat ? String(chat.sellerId) === String(userId) : false;
  const isBuyer = chat ? String(chat.buyerId) === String(userId) : false;

  useEffect(() => {
    loadChats();
    loadReviews();
  }, [deal.id]);

  const loadReviews = async () => {
    try {
      const response = await p2pService.getDealReviews(deal.id);
      if (response.success && response.reviews) {
        setReviews(response.reviews.map((r) => {
          const x = r as { reviewedUserId?: string; reviewedUsername?: string };
          return {
            id: r.id,
            reviewerId: r.reviewerId,
            reviewerUsername: r.reviewerUsername,
            reviewedUserId: x.reviewedUserId,
            reviewedUsername: x.reviewedUsername,
            rating: r.rating,
            comment: r.comment,
          };
        }));
      }
    } catch (error: any) {
      console.error('Error loading reviews:', error);
    }
  };

  const wsErrorLoggedRef = useRef(false);

  // WebSocket для моментальной доставки сообщений
  useEffect(() => {
    if (!userId || !deal.id) return;

    wsErrorLoggedRef.current = false;
    const socket = getSocket();
    
    const setupSocket = () => {
      if (socket.connected) {
        const chatIds = isSeller ? chats.map(c => c.id) : (chat ? [chat.id] : []);
        chatIds.forEach(chatId => {
          socket.emit('join_chat', { chatId, userId });
        });
        socket.emit('join_deal', { dealId: deal.id, userId });
      } else {
        socket.once('connect', () => {
          const chatIds = isSeller ? chats.map(c => c.id) : (chat ? [chat.id] : []);
          chatIds.forEach(chatId => {
            socket.emit('join_chat', { chatId, userId });
          });
          socket.emit('join_deal', { dealId: deal.id, userId });
        });
      }
    };
    
    setupSocket();

    const handleNewMessage = (data: { chatId: string; message: P2PMessage; chat: any; dealId?: string }) => {
      if (data.dealId && data.dealId !== deal.id) return;
      
      if (chat && data.chatId === chat.id) {
        setChat(prevChat => {
          if (!prevChat) return prevChat;
          const messageExists = prevChat.messages.some(m => m.id === data.message.id);
          const nextMessages = messageExists
            ? prevChat.messages
            : [...prevChat.messages, data.message].sort((a, b) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              );
          return {
            ...prevChat,
            messages: nextMessages,
            buyerReady: data.chat.buyerReady ?? prevChat.buyerReady,
            sellerReady: data.chat.sellerReady ?? prevChat.sellerReady,
            status: data.chat.status ?? prevChat.status,
            moneyTransferred: data.chat.moneyTransferred ?? prevChat.moneyTransferred,
          };
        });
      }

      setChats(prevChats => {
        const existingChat = prevChats.find(c => c.id === data.chatId);
        if (existingChat) {
          return prevChats.map(c => {
            if (c.id === data.chatId) {
              const messageExists = c.messages.some(m => m.id === data.message.id);
              const nextMessages = messageExists
                ? c.messages
                : [...c.messages, data.message].sort((a, b) =>
                    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
                  );
              const updatedChat = {
                ...c,
                messages: nextMessages,
                buyerReady: data.chat.buyerReady ?? c.buyerReady,
                sellerReady: data.chat.sellerReady ?? c.sellerReady,
                status: data.chat.status ?? c.status,
                moneyTransferred: data.chat.moneyTransferred ?? c.moneyTransferred,
              };
              
              if (chat && chat.id === data.chatId) {
                setChat(updatedChat);
              }
              
              return updatedChat;
            }
            return c;
          });
        } else {
          if (isDealCreator) {
            (async () => {
              try {
                const response = await p2pService.getChat(data.chatId);
                if (response.success && response.chat) {
                  if (response.chat.messages && response.chat.messages.length > 0) {
                    setChats(prevChats => {
                      const chatExists = prevChats.some(c => c.id === response.chat!.id);
                      if (chatExists) {
                        return prevChats.map(c => c.id === response.chat!.id ? response.chat! : c);
                      }
                      return [response.chat!, ...prevChats];
                    });
                  }
                }
              } catch (err) {
                console.error('[DealDetails] Error loading new chat:', err);
              }
            })();
          }
          return prevChats;
        }
      });
    };

    const handleChatUpdate = (data: { chatId: string; message?: P2PMessage; chat: any; dealId?: string }) => {
      if (data.dealId && data.dealId !== deal.id) return;
      
      if (chat && data.chatId === chat.id) {
        setChat(prevChat => {
          if (!prevChat) return prevChat;
          
          let messages = prevChat.messages;
          if (data.message) {
            const messageExists = messages.some(m => m.id === data.message!.id);
            if (!messageExists) {
              messages = [...messages, data.message].sort((a, b) => 
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              );
            }
          }
          
          return {
            ...prevChat,
            messages,
            buyerReady: data.chat.buyerReady ?? prevChat.buyerReady,
            sellerReady: data.chat.sellerReady ?? prevChat.sellerReady,
            status: data.chat.status ?? prevChat.status,
            moneyTransferred: data.chat.moneyTransferred ?? prevChat.moneyTransferred,
          };
        });
      }

      setChats(prevChats => {
        return prevChats.map(c => {
          if (c.id === data.chatId) {
            let messages = c.messages;
            if (data.message) {
              const messageExists = messages.some(m => m.id === data.message!.id);
              if (!messageExists) {
                messages = [...messages, data.message].sort((a, b) => 
                  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
                );
              }
            }
            
            const updatedChat = {
              ...c,
              messages,
              buyerReady: data.chat.buyerReady ?? c.buyerReady,
              sellerReady: data.chat.sellerReady ?? c.sellerReady,
              status: data.chat.status ?? c.status,
              moneyTransferred: data.chat.moneyTransferred ?? c.moneyTransferred,
            };
            
            if (chat && chat.id === data.chatId) {
              setChat(updatedChat);
            }
            
            if (updatedChat.buyerReady && updatedChat.sellerReady && updatedChat.status === 'in_progress') {
              setCurrentDeal(prev => ({
                ...prev,
                buyerId: updatedChat.buyerId,
                sellerId: updatedChat.sellerId,
                buyerUsername: updatedChat.buyerUsername,
                sellerUsername: updatedChat.sellerUsername,
              }));
            }
            
            return updatedChat;
          }
          return c;
        });
      });
    };

    const handleReviewAdded = (data: { dealId: string; review: any | null }) => {
      if (data.dealId === deal.id) {
        if (!data.review) {
          loadReviews();
          return;
        }
        setReviews(prevReviews => {
          const reviewExists = prevReviews.some(r => r.id === data.review?.id);
          if (reviewExists) return prevReviews;
          
          return [...prevReviews, {
            id: data.review.id,
            reviewerId: data.review.reviewerId,
            reviewerUsername: data.review.reviewerUsername,
            reviewedUserId: data.review.reviewedUserId,
            reviewedUsername: data.review.reviewedUsername,
            rating: data.review.rating,
            comment: data.review.comment,
          }];
        });
      }
    };

    const handleChatsListUpdated = (data: { dealId: string; newChat?: P2PChat }) => {
      if (data.dealId === deal.id) {
        if (data.newChat && isDealCreator) {
          setChats(prevChats => {
            const chatExists = prevChats.some(c => c.id === data.newChat!.id);
            if (chatExists) {
              return prevChats.map(c => c.id === data.newChat!.id ? data.newChat! : c);
            }
            return [data.newChat!, ...prevChats];
          });
        } else if (isDealCreator && !data.newChat) {
          loadChats();
        }
      }
    };

    const handleDealStatusUpdated = (data: { dealId: string; status: string; buyerId?: string; sellerId?: string }) => {
      if (data.dealId === deal.id) {
        setDealStatus(data.status as 'trading' | 'in_progress' | 'completed' | 'cancelled');
        if (data.buyerId || data.sellerId) {
          setCurrentDeal(prev => ({
            ...prev,
            buyerId: data.buyerId || prev.buyerId,
            sellerId: data.sellerId || prev.sellerId,
            buyerUsername: data.buyerId ? prev.buyerUsername : prev.buyerUsername,
            sellerUsername: data.sellerId ? prev.sellerUsername : prev.sellerUsername,
          }));
        }
        if (data.status === 'completed') {
          loadReviews();
          loadBalance();
          p2pService.getDeal(deal.id).then((res) => {
            if (res.success && res.deal) setCurrentDeal(res.deal);
          }).catch(() => {});
        }
      }
    };

    const handleChatBlocked = (data: { chatId: string; dealId: string; chat: any }) => {
      if (data.dealId !== deal.id) return;
      
      if (chat && data.chatId === chat.id) {
        setChat(prevChat => {
          if (!prevChat) return prevChat;
          return {
            ...prevChat,
            status: data.chat.status || prevChat.status,
            buyerReady: data.chat.buyerReady ?? prevChat.buyerReady,
            sellerReady: data.chat.sellerReady ?? prevChat.sellerReady,
            moneyTransferred: data.chat.moneyTransferred ?? prevChat.moneyTransferred,
          };
        });
      }
      
      setChats(prevChats => {
        return prevChats.map(c => {
          if (c.id === data.chatId) {
            return {
              ...c,
              status: data.chat.status || c.status,
              buyerReady: data.chat.buyerReady ?? c.buyerReady,
              sellerReady: data.chat.sellerReady ?? c.sellerReady,
              moneyTransferred: data.chat.moneyTransferred ?? c.moneyTransferred,
            };
          }
          return c;
        });
      });
    };

    socket.on('new_message', handleNewMessage);
    socket.on('chat_updated', handleChatUpdate);
    socket.on('review_added', handleReviewAdded);
    socket.on('chats_list_updated', handleChatsListUpdated);
    socket.on('deal_status_updated', handleDealStatusUpdated);
    socket.on('chat_blocked', handleChatBlocked);
    
    socket.on('connect', () => {
      const chatIds = isSeller ? chats.map(c => c.id) : (chat ? [chat.id] : []);
      chatIds.forEach(chatId => {
        socket.emit('join_chat', { chatId, userId });
      });
      socket.emit('join_deal', { dealId: deal.id, userId });
    });
    
    socket.on('connect_error', (error) => {
      if (!wsErrorLoggedRef.current) {
        wsErrorLoggedRef.current = true;
        console.warn('[WebSocket] Connection error:', error.message || error);
      }
    });

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('chat_updated', handleChatUpdate);
      socket.off('review_added', handleReviewAdded);
      socket.off('chats_list_updated', handleChatsListUpdated);
      socket.off('deal_status_updated', handleDealStatusUpdated);
      socket.off('chat_blocked', handleChatBlocked);
      socket.off('connect');
      socket.off('connect_error');
      
      const currentChatIds = isSeller ? chats.map(c => c.id) : (chat ? [chat.id] : []);
      currentChatIds.forEach((chatId: string) => {
        socket.emit('leave_chat', { chatId });
      });
      
      socket.emit('leave_deal', { dealId: deal.id });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.id, userId, deal.id, isDealCreator]);
  
  useEffect(() => {
    if (!userId || !deal.id || !isDealCreator) return;
    
    const socket = getSocket();
    if (socket.connected) {
      chats.forEach(c => {
        socket.emit('join_chat', { chatId: c.id, userId });
      });
    }
  }, [chats.map(c => c.id).join(','), userId, deal.id, isDealCreator]);

  const loadChats = async () => {
    setLoading(true);
    try {
      const response = await p2pService.getChats(deal.id);
      if (response.success && response.chats) {
        setChats(response.chats);
        
        if (isDealCreator) {
          // Создатель видит список чатов
        } else {
          const userChat = response.chats.find(c => 
            String(c.buyerId) === String(userId) || String(c.sellerId) === String(userId)
          );
          if (userChat) {
            setChat(userChat);
            loadChat(userChat.id);
          } else if (dealStatus === 'trading') {
            const createResponse = await p2pService.createChat(deal.id);
            if (createResponse.success && createResponse.chat) {
              setChat(createResponse.chat);
              setChats([...response.chats, createResponse.chat]);
              loadChat(createResponse.chat.id);
            }
          }
        }
      }
    } catch (error: any) {
      toast.error(error?.message || t('points.transferFailed'));
    } finally {
      setLoading(false);
    }
  };

  const loadChat = async (chatId: string, limit = 50) => {
    try {
      const response = await p2pService.getChat(chatId, limit);
      if (response.success && response.chat) {
        const newChat = response.chat;
        setChat(newChat);
        setChats(prev => prev.map(c => c.id === chatId ? newChat : c));
        
        const isParticipant = String(newChat.buyerId) === String(userId) || String(newChat.sellerId) === String(userId);
        if (isParticipant) {
          await p2pService.markChatAsRead(chatId);
        }
      }
    } catch (error: any) {
      console.error('Error loading chat:', error);
    }
  };

  const handleSelectChat = (selectedChat: P2PChat) => {
    setChat(selectedChat);
    loadChat(selectedChat.id);
  };

  const handleSendMessage = async () => {
    if (!chat || !messageText.trim()) return;
    if (!isChatParticipant || shouldBlockChat) return;

    setSendingMessage(true);
    try {
      const response = await p2pService.sendMessage(chat.id, messageText.trim());
      if (response.success && response.chat) {
        setMessageText('');
        setChat(response.chat);
        setChats(prev => prev.map(c => c.id === chat.id ? response.chat! : c));
      } else {
        toast.error(response.error || t('points.transferFailed'));
      }
    } catch (error: any) {
      toast.error(error?.message || t('points.transferFailed'));
    } finally {
      setSendingMessage(false);
    }
  };

  const handleReadyForDeal = async () => {
    if (!chat) return;

    setConfirmMessage(t('points.readyForDealConfirm') || 'Are you sure you want to mark yourself as ready for the deal? This action cannot be undone.');
    setConfirmAction(() => async () => {
      try {
        const response = await p2pService.setReadyForDeal(chat.id);
        if (response.success && response.chat) {
          setChat(response.chat);
          setChats(prev => prev.map(c => c.id === chat.id ? response.chat! : c));
        } else {
          toast.error(response.error || t('points.transferFailed'));
        }
      } catch (error: any) {
        console.error('Error setting ready:', error);
        toast.error(error?.response?.data?.error || error?.message || t('points.transferFailed'));
      }
      setShowConfirmModal(false);
      setConfirmAction(null);
      setIsImportantAction(false);
      setConfirmTitle(undefined);
    });
    setShowConfirmModal(true);
  };

  const handleDeleteDeal = async () => {
    setConfirmTitle(t('points.deleteDeal') || 'Delete Deal');
    setConfirmMessage(t('points.deleteDealConfirm') || 'Are you sure you want to delete this deal? This action cannot be undone.');
    setIsImportantAction(false);
    setConfirmAction(() => async () => {
      try {
        const response = await p2pService.deleteDeal(deal.id);
        if (response.success) {
          toast.success(t('points.dealDeleted') || 'Deal deleted successfully');
          onBack();
        } else {
          toast.error(response.error || 'Failed to delete deal');
        }
      } catch (error: any) {
        console.error('Error deleting deal:', error);
        toast.error(error?.response?.data?.error || error?.message || 'Failed to delete deal');
      }
      setShowConfirmModal(false);
      setConfirmAction(null);
    });
    setShowConfirmModal(true);
  };

  const handleMoneyTransferred = async () => {
    if (!chat) return;

    const defaultAmount = deal.price * deal.quantity;
    const amountToTransfer = (transferAmount && transferAmount > 0) ? transferAmount : defaultAmount;
    setConfirmTitle(t('points.confirmMoneyTransfer') || 'Confirm Money Transfer');
    setConfirmMessage(t('points.transferMoneyInstruction') || 'Transfer money to the seller according to the deal terms.');
    setIsImportantAction(true);
    setConfirmAction(() => async () => {
      try {
        const amountToTransfer = (transferAmount && transferAmount > 0) ? transferAmount : defaultAmount;
        const response = await p2pService.markMoneyTransferred(chat.id, amountToTransfer);
        if (response.success && response.chat) {
          setChat(response.chat);
          setChats(prev => prev.map(c => c.id === chat.id ? response.chat! : c));
          // Обновляем сделку с реальной суммой
          if (response.deal) {
            setCurrentDeal(response.deal);
          }
        } else {
          toast.error(response.error || t('points.transferFailed'));
        }
      } catch (error: any) {
        toast.error(error?.response?.data?.error || error?.message || t('points.transferFailed'));
      }
      setShowConfirmModal(false);
      setConfirmAction(null);
      setIsImportantAction(false);
      setConfirmTitle(undefined);
      setTransferAmount(null);
    });
    setShowConfirmModal(true);
  };

  const handleTransferPoints = async () => {
    if (!chat || transferringPoints) return;

    const quantityToTransfer = (transferQuantity && transferQuantity > 0) ? transferQuantity : deal.quantity;
    
    setConfirmMessage(t('points.transferPointsConfirm', { quantity: quantityToTransfer }) || `Are you sure you want to transfer ${quantityToTransfer} points? This action cannot be undone and will complete the deal.`);
    setIsImportantAction(false);
    setConfirmAction(() => async () => {
      setTransferringPoints(true);
      try {
        const response = await p2pService.transferPoints(chat.id, quantityToTransfer);
        if (response.success && response.chat) {
          setChat(response.chat);
          setChats(prev => prev.map(c => c.id === chat.id ? response.chat! : c));
          // Обновляем сделку с реальным количеством
          if (response.deal) {
            setCurrentDeal(response.deal);
          }
        } else {
          toast.error(response.error || t('points.transferFailed'));
        }
      } catch (error: any) {
        toast.error(error?.response?.data?.error || error?.message || t('points.transferFailed'));
      } finally {
        setTransferringPoints(false);
        setShowConfirmModal(false);
        setConfirmAction(null);
        setIsImportantAction(false);
        setConfirmTitle(undefined);
        setTransferQuantity(null);
      }
    });
    setShowConfirmModal(true);
  };

  const handleLeaveReview = async (rating: 'positive' | 'negative', comment?: string) => {
    if (!chat) return;

    const reviewedUserId = isSeller ? chat.buyerId : chat.sellerId;
    try {
      let response;
      if (editingReviewId) {
        response = await p2pService.updateReview(editingReviewId, rating, comment);
      } else {
        response = await p2pService.leaveReview(deal.id, reviewedUserId, rating, comment);
      }
      
      if (response.success && response.review) {
        toast.success(editingReviewId ? 'Review updated' : (t('points.reviewSubmitted') || 'Отзыв оставлен'));
        setShowReviewModal(false);
        setReviewComment('');
        setReviewRating(null);
        setEditingReviewId(null);
        if (editingReviewId) {
          setReviews(prevReviews => {
            const existing = prevReviews.find(r => r.id === editingReviewId);
            return prevReviews.map(r => r.id === editingReviewId ? {
              id: response.review!.id,
              reviewerId: response.review!.reviewerId,
              reviewerUsername: response.review!.reviewerUsername,
              reviewedUserId: (response.review as any).reviewedUserId ?? existing?.reviewedUserId,
              reviewedUsername: (response.review as any).reviewedUsername ?? existing?.reviewedUsername,
              rating: response.review!.rating,
              comment: response.review!.comment,
            } : r);
          });
        } else {
          setReviews(prevReviews => {
            const reviewExists = prevReviews.some(r => r.id === response.review!.id);
            if (reviewExists) return prevReviews;
            const reviewedUsername = isSeller ? chat.buyerUsername : chat.sellerUsername;
            const reviewedUserId = isSeller ? chat.buyerId : chat.sellerId;
            return [...prevReviews, {
              id: response.review!.id,
              reviewerId: response.review!.reviewerId,
              reviewerUsername: response.review!.reviewerUsername,
              reviewedUserId: (response.review as any).reviewedUserId ?? reviewedUserId,
              reviewedUsername: (response.review as any).reviewedUsername ?? reviewedUsername,
              rating: response.review!.rating,
              comment: response.review!.comment,
            }];
          });
        }
      } else {
        toast.error(response.error || t('points.transferFailed'));
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || error?.message || t('points.transferFailed'));
    }
  };

  const handleReviewButtonClick = (rating: 'positive' | 'negative') => {
    setReviewRating(rating);
    setShowReviewModal(true);
  };

  const handleSubmitReview = () => {
    if (reviewRating) {
      handleLeaveReview(reviewRating, reviewComment.trim() || undefined);
    }
  };

  const handleEditReview = (review: { id: string; rating: 'positive' | 'negative'; comment?: string }) => {
    setEditingReviewId(review.id);
    setReviewRating(review.rating);
    setReviewComment(review.comment || '');
    setShowReviewModal(true);
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (confirm(t('profile.reviews.deleteConfirm') || 'Are you sure you want to delete this review?')) {
      try {
        const response = await p2pService.deleteReview(reviewId);
        if (response.success) {
          toast.success(t('profile.reviews.deleted') || 'Review deleted');
          loadReviews();
        } else {
          toast.error(response.error || 'Failed to delete review');
        }
      } catch (error: any) {
        toast.error(error?.message || 'Failed to delete review');
      }
    }
  };

  const bothReady = chat ? chat.buyerReady && chat.sellerReady : false;
  const dealInProgress = dealStatus === 'in_progress' || (chat ? chat.status === 'in_progress' : false);
  const dealCompleted = dealStatus === 'completed';
  
  const isChatParticipant = chat ? (
    String(chat.buyerId) === String(userId) || String(chat.sellerId) === String(userId)
  ) : false;
  
  const activeChat = chats.find(c => 
    c.status === 'in_progress' && c.buyerReady && c.sellerReady
  ) || (chat && chat.status === 'in_progress' && chat.buyerReady && chat.sellerReady ? chat : undefined);
  
  const dealForCheck = currentDeal;
  
  const areBothChatUsersDealParticipants = chat && dealForCheck.buyerId && dealForCheck.sellerId ? (
    (String(chat.buyerId) === String(dealForCheck.buyerId) || String(chat.buyerId) === String(dealForCheck.sellerId)) &&
    (String(chat.sellerId) === String(dealForCheck.buyerId) || String(chat.sellerId) === String(dealForCheck.sellerId)) &&
    String(chat.buyerId) !== String(chat.sellerId)
  ) : false;
  
  const shouldBlockChat = chat ? (
    (areBothChatUsersDealParticipants && dealStatus === 'in_progress') ? false :
    (areBothChatUsersDealParticipants && dealStatus === 'completed') ? true :
    (dealStatus === 'trading') ? false :
    (!areBothChatUsersDealParticipants && (dealStatus === 'in_progress' || dealStatus === 'completed')) ? true :
    false
  ) : false;

  const shouldHideChat = Boolean(chat && !isChatParticipant && chat.messages.length === 0);
  const isReadOnlyChat = !isChatParticipant || shouldBlockChat;
  
  const moneyTransferred = chat
    ? (chat.moneyTransferred ?? chat.messages.some(m => m.moneyTransferred))
    : false;
  
  const isDealParticipant = Boolean(
    (dealForCheck.buyerId && String(dealForCheck.buyerId) === String(userId)) ||
    (dealForCheck.sellerId && String(dealForCheck.sellerId) === String(userId))
  );
  
  const handleBack = () => {
    if (isDealCreator && chat && chats.length > 0) {
      setChat(null);
    } else {
      onBack();
    }
  };

  const showDeleteButton = isDealCreator && dealStatus === 'trading' && !dealInProgress && !activeChat;

  return (
    <>
      <MobileSearch />
      
      {/* Back button — left, glass (layout as Points: left-4, min-w-[76px]) */}
      <button
        onClick={handleBack}
        className={`fixed top-4 left-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 -translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div
          className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={GLASS}
          {...glassHandlers}
        >
          <ArrowLeftIcon className="w-5 h-5 text-white" />
        </div>
      </button>

      {/* Balance — right, glass (layout as Points: right-4, same size) */}
      <Link
        href="/points"
        className={`fixed top-4 right-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div
          className="relative flex items-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={GLASS}
          {...glassHandlers}
        >
          <svg className="w-4 h-4 text-yellow-400 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z" />
          </svg>
          <span className="text-sm font-semibold text-white tabular-nums">{formatBalance(balance, 2)}</span>
        </div>
      </Link>

      <div className="space-y-6 pt-10 xl:pt-0">

      <DealInfoSection
        deal={currentDeal}
        dealStatus={dealStatus}
        chat={chat}
        isDealCreator={isDealCreator}
        onDeleteDeal={handleDeleteDeal}
        showDeleteButton={showDeleteButton}
      />

      {dealCompleted && (
        <DealReviewsSection
          reviews={reviews}
          userId={userId}
          isDealParticipant={isDealParticipant}
          onReviewButtonClick={handleReviewButtonClick}
          onEditReview={handleEditReview}
          onDeleteReview={handleDeleteReview}
        />
      )}

      {isDealCreator && chats.length > 0 && !chat && (
        <DealChatList
          deal={deal}
          dealStatus={dealStatus}
          chats={chats}
          userId={userId}
          activeChat={activeChat}
          onSelectChat={handleSelectChat}
        />
      )}

      {!isDealCreator && !chat && (
        <div 
          className="relative rounded-2xl overflow-hidden p-6"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.08)',
            border: '1px solid rgba(103, 0, 230, 0.2)',
            backdropFilter: 'blur(30px) saturate(180%)',
            WebkitBackdropFilter: 'blur(30px) saturate(180%)',
            boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.07), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
          }}
        >
          <p className="text-white/60">
            {t('points.noTransactions')}
          </p>
        </div>
      )}

      {chat && !shouldHideChat && (
        <DealChatSection
          deal={deal}
          dealStatus={dealStatus}
          chat={chat}
          userId={userId}
          isSeller={isSeller}
          isBuyer={isBuyer}
          isChatParticipant={isChatParticipant}
          shouldBlockChat={shouldBlockChat}
          shouldHideChat={shouldHideChat}
          isReadOnlyChat={isReadOnlyChat}
          bothReady={bothReady}
          dealInProgress={dealInProgress}
          dealCompleted={dealCompleted}
          moneyTransferred={moneyTransferred}
          transferringPoints={transferringPoints}
          messageText={messageText}
          sendingMessage={sendingMessage}
          onMessageTextChange={setMessageText}
          onSendMessage={handleSendMessage}
          onReadyForDeal={handleReadyForDeal}
          onMoneyTransferred={handleMoneyTransferred}
          onTransferPoints={handleTransferPoints}
          transferAmount={transferAmount}
          transferQuantity={transferQuantity}
          onTransferAmountChange={setTransferAmount}
          onTransferQuantityChange={setTransferQuantity}
        />
      )}

      <DealModals
        showReviewModal={showReviewModal}
        showConfirmModal={showConfirmModal}
        reviewRating={reviewRating}
        reviewComment={reviewComment}
        confirmMessage={confirmMessage}
        confirmTitle={confirmTitle}
        editingReviewId={editingReviewId}
        isImportantAction={isImportantAction}
        onCloseReviewModal={() => {
          setShowReviewModal(false);
          setReviewComment('');
          setReviewRating(null);
          setEditingReviewId(null);
        }}
        onCloseConfirmModal={() => {
          setShowConfirmModal(false);
          setConfirmAction(null);
          setConfirmMessage('');
          setIsImportantAction(false);
          setConfirmTitle(undefined);
          setTransferAmount(null);
          setTransferQuantity(null);
        }}
        onReviewCommentChange={setReviewComment}
        onSubmitReview={handleSubmitReview}
        onConfirmAction={() => {
          if (confirmAction) {
            confirmAction();
          }
        }}
      />
      </div>
    </>
  );
}
