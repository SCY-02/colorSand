# Export the five indexed sprite sheets, keeping the cream arrows and rainbow inlay.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.IO;
public static class WorkshopStars {
    static readonly string[] kinds = {"row","column","cross","burst","rainbow"};
    static readonly int[] dyes = {0xff5663,0xffd43c,0x42aff9,0x52d285,0xff8936,0xb782ef};
    static Color Mix(Color c, int dye) {
        double f = Math.Min(1, Math.Max(0, (c.R-Math.Max(c.G,c.B)-12)/52.0));
        f *= Math.Min(1,Math.Max(0,(28-Math.Min(c.GetHue(),360-c.GetHue()))/12));
        double light = (c.R-Math.Min(c.G,c.B))/255.0;
        int baseValue = Math.Min(c.G,c.B);
        return Color.FromArgb(c.A,
          (int)(c.R*(1-f)+f*(baseValue+light*(dye>>16))),
          (int)(c.G*(1-f)+f*(baseValue+light*((dye>>8)&255))),
          (int)(c.B*(1-f)+f*(baseValue+light*(dye&255))));
    }
    public static void Pack(string root) {
        using(var src = new Bitmap(Path.Combine(root,"art/source/blocks/relief-specials.png")))
        for (int k=0;k<5;k++) {
            int index=Math.Max(0,k-1);
            using(var body=new Bitmap(256,256))
            using(var atlas=new Bitmap(768,512,PixelFormat.Format8bppIndexed)) {
                using(var g=Graphics.FromImage(body)){
                    g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                    g.PixelOffsetMode=PixelOffsetMode.HighQuality;
                    g.DrawImage(src,new Rectangle(4,4,248,248),index%2*627,index/2*627,627,627,GraphicsUnit.Pixel);
                }
                // Reflect only the raised arrow, keeping the bottom edge of the mold in place.
                var pal=atlas.Palette;
                pal.Entries[0]=Color.Transparent;
                // 30 tonal values per pigment, plus warm metals, neutrals and rainbow bands.
                for(int i=0;i<6;i++)for(int j=0;j<30;j++){
                    int v=Math.Min(255,56+j*12), w= j<17 ? 0 : (j-17)*16;
                    pal.Entries[1+i*30+j]=Mix(Color.FromArgb(v,w,w),dyes[i]);
                }
                for(int j=0;j<24;j++){
                    int v=48+9*j;
                    pal.Entries[181+j]=Color.FromArgb(v,(int)(v*.91),(int)(v*.74));
                    pal.Entries[205+j]=Color.FromArgb(v,(int)(v*(.52+.014*j)),(int)(v*.06));
                }
                for(int j=0;j<24;j++)pal.Entries[229+j]=Color.FromArgb(186+j*3,163+j*4,138+j*5);
                pal.Entries[253]=Color.FromArgb(255,252,239);
                pal.Entries[254]=Color.FromArgb(255,216,88);
                pal.Entries[255]=Color.FromArgb(255,236,158);
                atlas.Palette=pal;
                var bytes=new byte[768*512];
                var lookup=new byte[32768];
                for(int y=0;y<256;y++)for(int x=0;x<256;x++){
                    bool inlay = (x>=62 && x<194 && y>=22 && y<227) || (x>=22 && x<235 && y>=64 && y<193);
                    var c=k==1 && inlay ? body.GetPixel(y,x>214 ? 428-x : x) : body.GetPixel(x,y);
                    if(c.A<130) continue;
                    for(int i=0;i<6;i++){
                        var d=k==4 && (x-126)*(x-126)+(y-124)*(y-124)<82*82 ? c : Mix(c,dyes[i]);
                        int key=(d.R>>3)*1024+(d.G>>3)*32+(d.B>>3);
                        if(lookup[key]==0){
                            int best=int.MaxValue;
                            for(int n=1;n<256;n++){
                                var p=pal.Entries[n];
                                int r=p.R-d.R,g=p.G-d.G,b=p.B-d.B, cost=r*r+g*g+b*b;
                                if(cost<best){best=cost;lookup[key]=(byte)n;}
                            }
                        }
                        bytes[(y+i/3*256)*768+x+i%3*256]=lookup[key];
                    }
                }
                var data=atlas.LockBits(new Rectangle(0,0,768,512),ImageLockMode.WriteOnly,atlas.PixelFormat);
                Marshal.Copy(bytes,0,data.Scan0,bytes.Length);
                atlas.UnlockBits(data);
                atlas.Save(Path.Combine(root,"assets/resources/art/blocks/special-"+kinds[k]+".png"), ImageFormat.Png);
            }
        }
    }
}
'@
[WorkshopStars]::Pack((Split-Path $PSScriptRoot))
