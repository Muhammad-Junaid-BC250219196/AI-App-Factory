package dev.factory.pocket;
import android.app.*;
import android.os.*;
import android.content.*;
import android.webkit.*;
import android.net.Uri;
import android.widget.Toast;
import android.view.*;
import java.io.*;
import android.util.Base64;

public final class MainActivity extends Activity {
    private WebView browser;
    private ValueCallback<Uri[]> picker;
    private byte[] bytes;
    private final String host="app-builder-two-drab.vercel.app";
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        browser=new WebView(this);
        setContentView(browser);
        browser.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){public WindowInsets onApplyWindowInsets(View v,WindowInsets i){
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;
        }});
        WebSettings options=browser.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){
                if ("mailto".equals(r.getUrl().getScheme()) && r.hasGesture()) {
                    try {startActivity(new Intent(Intent.ACTION_SENDTO,r.getUrl()));} catch(Exception e){notice("No email app found");}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri url=r.getUrl();
                if ("https".equals(url.getScheme()) && host.equals(url.getHost()) && url.getPath().matches("/api/(login|logout|pocket-ai)") && "POST".equals(r.getMethod())) return null;
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        browser.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(picker!=null)picker.onReceiveValue(null);
                picker=cb;
                try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),10);}
                catch(Exception e){picker.onReceiveValue(null);picker=null;}
                return true;
            }
        });
        browser.addJavascriptInterface(new Save(),"PocketFiles");
        try(InputStream in=getAssets().open("index.html"); ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int count;
            while((count=in.read(buf))!=-1)out.write(buf,0,count);
            browser.loadDataWithBaseURL("https://"+host+"/",out.toString("UTF-8"),"text/html","UTF-8",null);
        }catch(IOException e){notice("Cannot load app");}
    }
    private void notice(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    public final class Save {
        @JavascriptInterface public void write(String name,String data){
            if(name==null || data==null || !name.matches("(event.ics|motion.webm|motion.mp4|studio.png|post.png)") || data.length()>24000000)return;
            runOnUiThread(new Runnable(){public void run(){
                if(bytes!=null)return;
                try{
                    bytes=Base64.decode(data,Base64.DEFAULT);
                    String mime=name.endsWith("png")?"image/png":name.endsWith("ics")?"text/calendar":name.endsWith("mp4")?"video/mp4":"video/webm";
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime).addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,name),11);
                }catch(Exception e){bytes=null;notice("Save unavailable");}
            }});
        }
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        Uri uri=result==RESULT_OK && data!=null?data.getData():null;
        if(req==10 && picker!=null){
            picker.onReceiveValue(uri==null || !"content".equals(uri.getScheme())?null:new Uri[]{uri});picker=null;
        }
        if(req==11 && bytes!=null){
            if(uri!=null)try(OutputStream out=getContentResolver().openOutputStream(uri)){out.write(bytes);notice("Saved");}catch(Exception e){notice("Unable to save");}
            bytes=null;
        }
    }
    @Override protected void onDestroy(){browser.destroy();super.onDestroy();}
}
