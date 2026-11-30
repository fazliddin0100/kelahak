'use client';
import EimzoKeyStep, { type EimzoChallenge } from '@/components/EimzoKeyStep';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, UserPlus } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PENDING_ACCESS_MESSAGE } from '@/lib/authConstants';
import { getPostLoginPath } from '@/lib/authRedirect';
import * as z from 'zod';

import backgroundImage from '../../../public/basgraund.webp';
import mexonLogo from '../../../public/mexon-mark.png';

const formSchema = z.object({
  login: z.string().min(1, 'Username majburiy'),
  password: z.string().min(6, 'Parol kamida 6 belgidan iborat bo‘lishi kerak'),
});

export default function LoginPage() {
  const [responseMessage, setResponseMessage] = useState<string | null>(() => {
    if (
      typeof window !== 'undefined' &&
      window.location.search.includes('pending=approval')
    ) {
      return PENDING_ACCESS_MESSAGE;
    }
    return null;
  });

  const [eimzo, setEimzo] = useState<EimzoChallenge | null>(null);

  const finishLogin = (data: Record<string, unknown>) => {
    toast.success('Xush kelibsiz!');
    window.location.replace(getPostLoginPath(data as Parameters<typeof getPostLoginPath>[0]));
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { login: '', password: '' },
  });

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    try {
      const sanitizedData = {
        login: values.login.trim(),
        password: values.password.trim(),
      };

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizedData),
      });

      const data = await res.json();
      if (res.ok && data.step === 'eimzo') {
        // Parol to'g'ri — E-IMZO kaliti bilan tasdiqlash bosqichi
        form.reset({ login: sanitizedData.login, password: '' });
        setResponseMessage(null);
        setEimzo(data);
        return;
      }
      if (res.ok) {
        finishLogin(data);
        return;
      } else {
        const errorMsg =
          data.code === 'PENDING_APPROVAL' ?
            data.message || PENDING_ACCESS_MESSAGE
          : data.message || 'Xatolik yuz berdi';
        setResponseMessage(errorMsg);
        toast.error(errorMsg);
      }
    } catch (err) {
      console.error(err);
      toast.error('Server bilan bog‘liq xatolik yuz berdi');
    }
  };

  return (
    <div
      className="min-h-screen flex justify-center items-center bg-linear-to-br from-gray-50 to-gray-100 p-4"
      style={{ backgroundImage: `url(${backgroundImage.src})` }}>
      <div className="w-full max-w-md p-8 mx-auto rounded-2xl shadow-xl bg-white/90 backdrop-blur-sm border border-gray-200">
        {/* Logo */}
        <div className="w-24 h-20 mx-auto mb-6 flex items-center justify-center rounded-2xl bg-brand-ink p-2 shadow-md">
          <Image
            src={mexonLogo}
            alt="Mezon"
            width={512}
            height={324}
            className="h-14 w-[5.5rem] object-contain"
          />
        </div>

        {/* Sarlavha */}
        <h2 className="text-3xl font-bold text-center text-gray-800 mb-8">
          Tizimga kirish
        </h2>

        {/* Xato/Xabar */}
        {responseMessage && (
          <p
            className={`text-center mb-6 p-3 rounded-lg text-sm font-medium transition-all ${
              responseMessage.includes('Muvaffaqiyatli') ?
                'bg-green-50 text-green-700 border border-green-200'
              : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
            {responseMessage}
          </p>
        )}

        {eimzo ?
          <EimzoKeyStep
            challenge={eimzo}
            login={form.getValues('login')}
            onSuccess={finishLogin}
            onCancel={() => setEimzo(null)}
          />
        : <>
        {/* Forma */}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <FormField
              control={form.control}
              name="login"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-700">Login</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Loginingizni kiriting"
                      autoComplete="username"
                      {...field}
                      className="h-12 text-base border-gray-300 focus:border-gold focus:ring-gold"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-gray-700">Parol</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="Parolingizni kiriting"
                      autoComplete="current-password"
                      {...field}
                      className="h-12 text-base border-gray-300 focus:border-gold focus:ring-gold"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="w-full h-12 text-lg font-semibold bg-primary hover:bg-primary-hover text-white shadow-sm transition-colors duration-150">
              Kirish
            </Button>
          </form>
        </Form>

        {/* Zamonaviy "Ro‘yxatdan o‘tish" havolasi */}
        <div className="mt-8 text-center">
          <p className="text-sm text-gray-600 mb-3">Hisobingiz yo‘qmi?</p>
          <Link
            href="/sign-up"
            className="group inline-flex items-center gap-2 text-base font-medium text-primary hover:text-primary-hover transition-colors duration-150">
            <UserPlus className="w-5 h-5 group-hover:scale-110 transition-transform" />
            <span className="relative">
              Ro‘yxatdan o‘tish
              <span className="absolute -bottom-0.5 left-0 h-0.5 w-0 bg-gold transition-all duration-150 group-hover:w-full"></span>
            </span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
        </>
        }
      </div>
    </div>
  );
}
