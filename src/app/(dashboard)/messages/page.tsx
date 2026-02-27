"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSelectedBusiness } from "@/contexts/business-context";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  MessageSquare,
  Send,
  Bot,
  User,
  Hash,
} from "lucide-react";

interface Conversation {
  id: string;
  customer_id: string;
  platform: "whatsapp" | "instagram";
  status: string;
  auto_mode: boolean;
  last_message_at: string;
  customer?: {
    id: string;
    name: string | null;
    phone: string | null;
    platform_type: string;
  };
}

interface Message {
  id: string;
  content: string;
  is_from_business: boolean;
  platform_type: string;
  created_at: string;
}

export default function MessagesPage() {
  const { selectedBusiness } = useSelectedBusiness();
  const supabase = createClient();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvo, setSelectedConvo] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const fetchConversations = useCallback(async () => {
    if (!selectedBusiness) return;
    try {
      const { data: convos } = await supabase
        .from("conversations")
        .select("*")
        .eq("business_id", selectedBusiness.id)
        .eq("status", "active")
        .order("last_message_at", { ascending: false });

      if (!convos || convos.length === 0) {
        setConversations([]);
        setLoading(false);
        return;
      }

      const customerIds = [...new Set(convos.map((c) => c.customer_id))];
      const { data: customers } = await supabase
        .from("chat_customers")
        .select("id, name, phone, platform_type")
        .in("id", customerIds);

      const customerMap = new Map(
        (customers || []).map((c) => [c.id, c]),
      );

      const enriched = convos.map((c) => ({
        ...c,
        customer: customerMap.get(c.customer_id) || undefined,
      }));

      setConversations(enriched);
    } finally {
      setLoading(false);
    }
  }, [selectedBusiness]);

  const fetchMessages = useCallback(
    async (conversationId: string, customerId: string) => {
      if (!selectedBusiness) return;
      setMessagesLoading(true);
      try {
        const { data } = await supabase
          .from("chat_messages")
          .select("*")
          .eq("business_id", selectedBusiness.id)
          .eq("customer_id", customerId)
          .order("created_at", { ascending: true });
        setMessages(data || []);
      } finally {
        setMessagesLoading(false);
      }
    },
    [selectedBusiness],
  );

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (selectedConvo) {
      fetchMessages(selectedConvo.id, selectedConvo.customer_id);

      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(() => {
        fetchMessages(selectedConvo.id, selectedConvo.customer_id);
      }, 10000);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [selectedConvo, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !selectedConvo || !selectedBusiness) return;
    setSending(true);
    try {
      await supabase.from("chat_messages").insert({
        customer_id: selectedConvo.customer_id,
        business_id: selectedBusiness.id,
        content: newMessage.trim(),
        is_from_business: true,
        platform_type: selectedConvo.platform,
      });

      await supabase
        .from("conversations")
        .update({ last_message_at: new Date().toISOString() })
        .eq("id", selectedConvo.id);

      setNewMessage("");
      fetchMessages(selectedConvo.id, selectedConvo.customer_id);
    } catch (err) {
      console.error("Failed to send message:", err);
    } finally {
      setSending(false);
    }
  };

  const handleToggleAutoMode = async (convo: Conversation) => {
    if (!selectedBusiness) return;
    const newMode = !convo.auto_mode;
    await supabase
      .from("conversations")
      .update({ auto_mode: newMode })
      .eq("id", convo.id);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === convo.id ? { ...c, auto_mode: newMode } : c,
      ),
    );
    if (selectedConvo?.id === convo.id) {
      setSelectedConvo({ ...selectedConvo, auto_mode: newMode });
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return "Today";
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    return d.toLocaleDateString();
  };

  if (!selectedBusiness) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Select a business to view messages.
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-10rem)] gap-4">
      <div className="w-80 flex flex-col border rounded-lg bg-white overflow-hidden">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-900">Conversations</h2>
          <p className="text-xs text-muted-foreground">
            {conversations.length} active
          </p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-sm text-muted-foreground text-center">
              Loading...
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <MessageSquare className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">No conversations yet</p>
            </div>
          ) : (
            conversations.map((convo) => (
              <div
                key={convo.id}
                onClick={() => setSelectedConvo(convo)}
                className={`flex items-center gap-3 p-3 cursor-pointer hover:bg-gray-50 border-b transition-colors ${
                  selectedConvo?.id === convo.id ? "bg-orange-50" : ""
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 flex-shrink-0">
                  <User className="h-5 w-5 text-gray-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium truncate">
                      {convo.customer?.name || convo.customer?.phone || "Unknown"}
                    </span>
                    <span className="text-xs text-muted-foreground flex-shrink-0">
                      {formatDate(convo.last_message_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Badge
                      variant="outline"
                      className="text-[10px] px-1 py-0 h-4"
                    >
                      {convo.platform === "whatsapp" ? "WA" : "IG"}
                    </Badge>
                    {convo.auto_mode && (
                      <Badge
                        variant="secondary"
                        className="text-[10px] px-1 py-0 h-4 bg-green-100 text-green-700"
                      >
                        AI
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col border rounded-lg bg-white overflow-hidden">
        {!selectedConvo ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <MessageSquare className="h-12 w-12 mb-4 opacity-30" />
            <p>Select a conversation to view messages</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100">
                  <User className="h-5 w-5 text-orange-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm">
                    {selectedConvo.customer?.name ||
                      selectedConvo.customer?.phone ||
                      "Unknown"}
                  </h3>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">
                      {selectedConvo.platform === "whatsapp"
                        ? "WhatsApp"
                        : "Instagram"}
                    </Badge>
                    {selectedConvo.customer?.phone && (
                      <span className="text-xs text-muted-foreground">
                        {selectedConvo.customer.phone}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="auto-mode"
                  className="text-xs text-muted-foreground"
                >
                  {selectedConvo.auto_mode ? "AI Mode" : "Manual"}
                </Label>
                <Switch
                  id="auto-mode"
                  checked={selectedConvo.auto_mode}
                  onCheckedChange={() => handleToggleAutoMode(selectedConvo)}
                />
                <Bot
                  className={`h-4 w-4 ${selectedConvo.auto_mode ? "text-green-600" : "text-gray-400"}`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messagesLoading && messages.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-8">
                  Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-8">
                  No messages yet
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.is_from_business ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                        msg.is_from_business
                          ? "bg-orange-600 text-white rounded-br-md"
                          : "bg-gray-100 text-gray-900 rounded-bl-md"
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap">
                        {msg.content}
                      </p>
                      <p
                        className={`text-[10px] mt-1 ${msg.is_from_business ? "text-orange-200" : "text-muted-foreground"}`}
                      >
                        {formatTime(msg.created_at)}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t p-4">
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={sending}
                  className="flex-1"
                />
                <Button
                  onClick={handleSendMessage}
                  disabled={!newMessage.trim() || sending}
                  className="bg-orange-600 hover:bg-orange-700"
                  size="icon"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
