import {createClient} from 'npm:@supabase/supabase-js@2.119.0';
import {handleSocial} from './handler.mjs';

const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
Deno.serve((request: Request) => handleSocial(request,client));
