// Takip parametreleri ve siteye özel kurallar. Kaynak: sitelerin kendi linkleri; ClearURLs, AdGuard, Brave ve
// DandelionSprout listeleriyle karşılaştırılarak kontrol edildi (Aralık 2026).
// Adlar küçük harfle yazılır. Sonu * olanlar önektir.
const w = (s) => s.trim().split(/\s+/);

// ---- Her sitede silinenler -------------------------------------------------
export const GENERIC = w(`
utm_* utm-* utm mtm_* mtm matomo_* pk_* piwik_* hsa_* ga_* gad_* gaa_* itm_* otm_* hmb_* hsctatracking __hs* _hs*
fbclid fb_* fbadid hc_ref hc_location gclid gclsrc gclaw dclid gbraid wbraid msclkid yclid ysclid ymclid ymid twclid ttclid ttadid tgclid
li_fat_id li_medium li_source lipi trk trkcampaign trkinfo  rcm rdt_cid sccid scclid sc_cid scid_* epik  qclid iclid rtkcid
tblci taid obclid outbrainclickid dicbo oborigurl ob_click_id nbcid vmcid bbeml aiad_clid unicorn_click_id adsterra_* _zucks_suid famad_xuid jmtyclid ldtag_cl
igshid igsh ig_rid ig_mid mibextid mc_cid mc_eid mc_tc mkt_* mkwid pcrid oly_* vero_* elq* _hsenc _hsmi _ke _kx klaviyo_id
ml_subscriber ml_subscriber_hash ml_sub ml_sub_hash ck_subscriber_id omnisendcontactid bsft_* _bhlid sms_* mindbox-* emci emdi ceid
dm_i dm_t et_rid et_cid et_lid sfmc_* sfmc sfmckey sfmc_sub spmailingid spuserid spjobid spreportid s_cid s_kwcid ef_id gps_adid
wickedid wickedsource _cldee _clde  rb_clickid __s __io_lv _io_session_id ss_campaign_* ss_source ss_email_id _bta_* __cf_chl_* 
_ga _gl _gac _gid _gcl_* __utm* _openstat gtm_*  usqp guccounter guce_referrer guce_referrer_sig
_branch_* _x_tr_pto adj_* adjust_* af_* deep_link_sub* deep_and_deferred is_retargeting campaignid adgroupid adsetid adset_id  ad_name adset_name  campaign_name
cjevent cjdata cje cjpixel awc awinaffid awinmid affid aff_id affiliate_id aff_sub* aff_trace_key aff_platform aff_fcid aff_fsk admitad_uid irclickid irgwc ircid ir_* sscid shrsl_* ranmid raneaid ransiteid
pjx* pjclid x-clickref clickref clickid click_id external_click_id irclid tduid afsrc btag maf oprtrack asgtbndr
 cm_* cmpid cmp_id cmpgn extcmp intcmp int_cmp dcmp ns_mchannel ns_source ns_campaign ns_linkname ns_fee echobox xtor xtref xts
at_medium at_campaign at_custom* at_campaign_type at_creation at_emailtype at_link* at_ptr_name at_recipient_* at_send_date at_format at_platform at_channel at_network at_variant at_general_placement at_detail_placement
wt_* wt.* wtmc sc_src sc_lid sc_llid sc_eh sc_uid sc_customer sc_campaign sc_channel sc_content sc_medium sc_outcome sc_geo sc_country
srsltid ref_src ref_url refsrc ref_* referrer referer referral_source referringsource tracking_source   share_id shareid share_app_id share_link_id share_item_id share_source share_medium share_from share_token_id sharetype share_type sharedby shared_by
sender_device sender_web_id is_from_webapp is_copy_url social_share_type _r _t
__twitter_impression tw_* twsrc spm scm spot_im_redirect_source vsm_* vc_lpp beyond_uz* uzcid bemobdata emcs_t ems_dl _sgm_* 
adobe_mc* mboxsession  trbo* cstrackid nx_source personaclick_* ebisadid ebisother* loclid line_uid mt_link_id cx_* os_ehash user_email_address tcsack ceneo_spo cndid
nb_* ncid mkcid mktcid wbdcd hss_channel hootpostid soc_src soc_trk ss_ref smcid s_campaign  dclick ftag ito icid cmpgnid tt_medium tt_content
_gsid _pos _psq _ss _sid _fid _v pr_prod_strat pr_rec_id pr_rec_pid pr_ref_pid pr_seq rfsn
action_object_map action_ref_map action_type_map __readwiselocation sfnsn sfnsw mcp_token cb_source fref idw-*
esid mboxsession mboxmcgvid mboxhost int_campaign int_content int_medium int_source int_term int_cmpid
campaign can_id email_referrer email_subject source_widget_id source_caller source_location sub_rt mbid bxid hasha hashb hashc ueid qsrc ssrc idealoid adid spartner intcid dop_*
ad_content ad_prodid ad_src ad_medium ad_network ad_pvid adcampaigngroup adcid adgroup adgroup_id adgrpid adg_id adnxs_* adposition adroll_* ads_adid ads_cmpid ads_creative ads_matchtype ads_network ads_params ads_targetid subid subid1 subid2 subid3 clid
clickedfromcategory wp_source sznclid impradid impradname referral_id referralcode refer_code sv_* sref oref affcode affname afflid affiliateid affiliatecode a_aid a_fid a_bid aftrack afftrack aff_track aff_click_id aff_network aff_platform
act_poa actcampaigntype actsource algo_exp_id algo_expid algo_pvid amp_device_id amp_gsa ampcid analytics_context analytics_trace_id aem_p4p_detail appnxsid as_campaign as_channel as_source as_camptype asclid b_campaign b_medium b_source brave-*
c3ch c3nid ckmc ckmsc cl_aid cl_ch cl_crtv cl_pub cl_vend clckid clickorigin clickthruemail cj_* cjaid cjcid cjeventid cjid cjpid cjsid cndid cpa-perf criteoid cri_prebid dc_adgroupid dc_campid dcm_* dgcid dm_campaign dpg_* dsp_uid dspuserid
e_criteoid e_pubcid effi_id* effect_* embeds_referring_euri embeds_referring_origin eml-* ex_cid ext_source fb-* fpaffiliate ft_* gdffi gdfms gdftrk geniuslink ggcid giaudi_id googleloc gtmtrack hubspotutk hvadid hvdev hvnetw hvpone hvpos hvptwo hvqmt hvrand hvtargid hvlocint hvlocphy hvbmt hvdvcmdl hvexid hvaraid
in_source im_company imp_id impr_uid ir_cid iradid irclid irpid istcompanyid istfeedid istitemid istbid k_clickid keywordsellerid km_adgroup km_partner lgw_code lgwcode lctg link_source litb_from lotameid mktcid mktgcampaignp mktids mr:* mt_* mktc mi_u
nosto nosto_source nr_email_referer nrtv_* ns__t ns__p ntv_fpc o_lid oft_* omnisendcontactid om_mmc orig_referrer osocial partner_device_id pa-partnerid phcursor pm_campaign pm_medium pm_source pubref quantcastid recommended_by recommended_code recs_source refclickid refdomain relatedposts_*
retailattributiontoken rmtsref rndad sa-user-id* sap-outbound-id sclickid scm-url sifi_uid smtyp src_campaign src_content src_custom src_medium src_source src_term sp_campaign sp_medium sp_source ssaid ssp_uid strackid sub1 sub2 sub3 sub4 sub5 sub_aff_id sudaref
tduid trkid trksid _trkparms _trksid tracksource traffic_source trafficsource tyutm_* stm_* wickedid wpsrc xptdk yadclid yagclid zanpid zarsrc vgo_ee vfsec wprov mc_user_id  __cn_tracker __cq_uuid _biz_* _ly_c _ly_r _rdc _rdr _rlid _source_page _zldp _zldt
`);

// Değeri paylaşım kaynağını gösteriyorsa silinenler ("source=twitter" gider, "source=hava-durumu" kalır)
export const AMBIGUOUS = new Set(w('source src from via campaign channel cmp share shared sr_share utm_src'));
export const SHARE_VALUE = /^(share|shared|sharing|twitter|x|tw|facebook|fb|instagram|ig|insta|threads|whatsapp|wa|telegram|tg|linkedin|reddit|tiktok|youtube|pinterest|snapchat|discord|messenger|bluesky|mastodon|copy|copylink|clipboard|email|e-?mail|newsletter|mail|rss|social|sms|push|notification|qr|qrcode|ios|iphone|android|app|mobile_?app|sharebutton|native_?share|google|bing|chatgpt\.com|chatgpt|perplexity|homepage|feed)([-_ .+]?(share|shared|link|button|web|app|post|story|bio|ad|ads|icon|android|ios|copy|click))*$/i;

// Kod barındırma sitelerinde ?ref= bir dal adıdır; başka her yerde yönlendiren bilgisidir
export const REF_FUNCTIONAL = /(^|\.)(github\.com|githubusercontent\.com|gitlab\.[a-z.]+|bitbucket\.org|codeberg\.org|gitea\.[a-z.]+)$|^(api|git|gitlab)\./;

// İmzalı veya oturum açma linkleri: tek bir parametre silinse bile bozulurlar, hiç dokunma
export const SIGNED = new Set(w('x-amz-signature x-goog-signature x-oss-signature x-cos-signature x-tos-signature key-pair-id signature sig hmac awsaccesskeyid redirect_uri response_type client_id samlrequest samlresponse code_challenge oobcode id_token access_token verify_token reset_token'));
export const AUTH_HOST = /^(accounts?|login|auth|sso|signin|oauth2?|idp)\./;

// ---- Siteye özel -----------------------------------------------------------
// keep: yalnızca bunlar kalır. drop: genel listeye ek olarak bunlar gider.
// item: ürün/gönderi sayfası yolu; bu sayfalarda yalnızca itemKeep kalır.
// Alan adında ".*" her ülke uzantısı demektir.
const S = (name, hosts, r) => ({
  name, hosts: w(hosts), keep: r.keep != null ? w(r.keep) : null, drop: r.drop ? w(r.drop) : [],
  item: r.item, itemKeep: r.itemKeep ? w(r.itemKeep) : [], fix: r.fix,
});

export const SITES = [
  // Sosyal
  S('X / Twitter', 'x.com twitter.com fixupx.com fxtwitter.com vxtwitter.com', { keep: 'q f text url hashtags in_reply_to list_id screen_name user_id tweet_id' }),
  S('Instagram', 'instagram.com ddinstagram.com', { keep: 'q img_index story_media_id' }),
  S('Threads', 'threads.net threads.com', { keep: 'q text url' }),
  S('TikTok', 'tiktok.com', { keep: 'q' }),
  S('Facebook', 'facebook.com fb.watch', { keep: 'v story_fbid id fbid set q u quote hashtag comment_id reply_comment_id multi_permalinks album_id sk event_time_id next' }),
  S('Reddit', 'reddit.com redd.it', { keep: 'q sort t context depth type restrict_sr after before count title url text selftext' }),
  S('LinkedIn', 'linkedin.com', { keep: 'currentjobid keywords geoid location url commenturn replyurn dashcommenturn dashreplyurn f_*' }),
  S('Pinterest', 'pinterest.*', { keep: 'q url media description', fix: (p) => p.replace(/^(\/pin\/[^/]+)\/sent\/?$/, '$1/') }),
  S('Snapchat', 'snapchat.com', { keep: 'q' }),
  S('Bluesky', 'bsky.app', { keep: 'q text' }),
  S('Telegram', 't.me telegram.me telegram.dog', { keep: 'start startgroup startchannel startapp startattach game single comment thread t url text boost admin voicechat videochat livestream attach slug profile direct' }),
  S('Quora', 'quora.com', { keep: 'q type' }),
  S('Tumblr', 'tumblr.com', { drop: 'source' }),
  S('VK', 'vk.com vk.ru', { drop: 'from ref rpt trackcode' }),
  S('Weibo', 'weibo.com weibo.cn', { drop: 'from mod loc weibo_id dt_dapp refer_flag luicode lfid featurecode sudaref' }),
  S('Xiaohongshu', 'xiaohongshu.com', { drop: 'app_platform app_version share_from_user_hidden xsec_source type author_share xhsshare shareredid apptime share_channel appuid ignoreengage source' }),
  S('Zhihu', 'zhihu.com', { drop: 'utm_psn share_code' }),
  // Video / müzik
  S('YouTube', 'youtube.com youtube-nocookie.com youtu.be', { keep: 'v t start end list index lc q search_query sp clip clipt time_continue playlist autoplay loop mute controls sub_confirmation sort' }),
  S('Spotify', 'spotify.com', { keep: 'highlight t q', fix: (p) => p.replace(/^\/intl-[a-z-]+(?=\/)/i, '') }),
  S('Apple', 'music.apple.com podcasts.apple.com apps.apple.com itunes.apple.com books.apple.com tv.apple.com', { keep: 'i l id term ppid eventid platform showid' }),
  S('Apple', 'apple.com', { drop: 'cid aosid aos_* afid itscg itsct fnode' }),
  S('SoundCloud', 'soundcloud.com', { keep: 'q' }),
  S('Twitch', 'twitch.tv', { keep: 't sort filter range term' }),
  S('Vimeo', 'vimeo.com', { drop: 'share fl fe embedded source owner' }),
  S('Deezer', 'deezer.com deezer.page.link', { keep: 'q' }),
  S('Tidal', 'tidal.com', { keep: 'q' }),
  S('Netflix', 'netflix.com', { drop: 'trackid tctx trkid s vlang preventintent src' }),
  S('Bandcamp', 'bandcamp.com', { drop: 'from search_item_id search_item_type search_match_part search_page_id search_page_no search_rank search_sig' }),
  S('bilibili', 'bilibili.com', { drop: 'spm_id_from vd_source from from_source from_spmid seid share_session_id share_plat share_tag share_times timestamp unique_k bbid ts buvid is_story_h5 mid plat_id up_id bsource msource visit_id session_id trackid live_from launch_id broadcast_type csource hotrank refer_from sourcefrom -arouter' }),
  S('Douyin', 'douyin.com iesdouyin.com', { keep: 'modal_id' }),
  S('IMDb', 'imdb.com', { drop: 'pf_rd_* ref' }),
  // Yazı / haber
  S('Substack', 'substack.com', { drop: 'r triedredirect isfreemail token showwelcomeonshare s' }),
  S('Medium', 'medium.com', { keep: 'q sk' }),
  S('New York Times', 'nytimes.com', { drop: 'smid smtyp smprod emc instance_id nl regi_id segment_id te user_id partner searchresultposition action module pgtype region contentcollection clicksource auth login rref version contentplacement position ref abt index block pool req_id algo imp_id variant surface fellback source' }),
  S('Washington Post', 'washingtonpost.com', { drop: 'itid tid wpisrc wpmk carta-url s_l' }),
  S('BBC', 'bbc.com bbc.co.uk', { drop: 'ocid ns_* pinned_post_* ' }),
  S('The Guardian', 'theguardian.com', { drop: 'cmp intcmp acquisitiondata reader_revenue' }),
  S('Bloomberg', 'bloomberg.com', { drop: 'sref srnd in_source leadsource' }),
  S('WSJ', 'wsj.com marketwatch.com barrons.com', { drop: 'mod reflink page pos tesla ns' }),
  S('Economist', 'economist.com', { drop: 'fsrc' }),
  S('Forbes', 'forbes.com', { drop: 'sh ss' }),
  S('Wikipedia', 'wikipedia.org wikimedia.org', { drop: 'wprov searchtoken' }),
  S('Stack Exchange', 'stackoverflow.com stackexchange.com superuser.com serverfault.com askubuntu.com', {
    drop: 'rq lq so_* noredirect', fix: (p) => p.replace(/^(\/[qa]\/\d+)\/\d+\/?$/, '$1'), // son sayı paylaşanın üye numarası
  }),
  // Arama
  S('Google', 'google.*', { drop: 'ved ei sa usg sxsrf gs_l gs_lcp gs_lcrp gs_lp gs_ssp gs_ivs sclient oq aqs sourceid source biw bih dpr iflsig uact sca_esv sca_upv rlz client ie oe gws_rd cshid fbs ictx vet sqi usp ouid rtpof sd authuser pli gsas g_st g_ep entry skid shem lqi mstk csui aep ntc ech psig ust cad rct opi pcampaignid pcampaign bshm kgs fir bvm cd tbnh tbnw tbnid docid itg hcb safe_search_src atyp nfpr_src coh sei sstk spell shndl entrypoint lpsid gl_src stick_src esrc dti origin referrer' }),
  S('Bing', 'bing.com', { drop: 'cvid form sk sp sc qs pq ghc ghsh ghacc ghpl refig ig msockid towww redig ajf ptn hsh fclid psq ver pc ocid mkt_src plvar lq' }),
  S('DuckDuckGo', 'duckduckgo.com', { drop: 't atb iar' }),
  S('Yandex', 'yandex.*', { drop: 'clid win msid suggest_reqid source-serpid src from from_source redircnt source rnd stype lr_src serp-reqid persistent_id utm_referrer wprid csg' }),
  S('Yahoo', 'yahoo.com yahoo.co.jp', { drop: 'fr fr2 ncid .tsrc tsrc _ylt _ylu soc_src soc_trk ei ck hspart hsimp' }),
  S('Baidu', 'baidu.com', { keep: 'wd word pn id kw z' }),
  // Alışveriş
  S('Amazon', 'amazon.*', {
    keep: 'k s i rh bbn node page field-keywords url me asin', item: /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin|o\/asin)\/([a-z0-9]{10})/i,
  }),
  S('eBay', 'ebay.*', { drop: '_trkparms _trksid ssrc content_source channel_type hash amdata epid mkevt mkcid mkrid campid customid toolid ssspo sssrc ssuid widget_ver media norover siteid _from_src itmmeta itmprp var_src loc_* _skw', item: /^\/itm\//, itemKeep: 'var', fix: (p) => p.replace(/^\/itm\/[^/]+\/(\d{9,})\/?$/, '/itm/$1') }),
  S('AliExpress', 'aliexpress.*', { drop: 'spm scm* algo_* btsid ws_ab_test sk aff_* dp af terminal_id pvid gps-id curpagelogid pdp_* utparam* srcsns spreadtype biztype social_params image tt templateid mergeprefix afsmartredirect businesstype title platform gatewayadapt sourcetype initiative_id', item: /^\/(item|i)\// }),
  S('Temu', 'temu.com', { drop: '_x_* _oak_* _p_* refer_* _bg_fs _r_src top_gallery_url spec_gallery_id share_* sub_locale_src _cmsg_* freesia_scene sticky_type g_src search_method is_back', item: /-g-\d+\.html$/ }),
  S('Shein', 'shein.*', { drop: 'src_* ici pagelistsource scici imgratio url_from adp share_* cn_* onelink koc_* localcountry', item: /-p-\d+(-cat-\d+)?\.html$/, itemKeep: 'attr_ids main_attr mallcode skucode' }),
  S('Etsy', 'etsy.com', { drop: 'click_key click_sum ga_* organic_search_click ref pro frs sts plkey crt content_source logging_key dd', item: /\/listing\/\d+/, itemKeep: 'variation0 variation1 variation2' }),
  S('Walmart', 'walmart.com', { drop: 'athbdg athcpid athpgid athznid athmtid athstid athguid athancid athena u1 oid wmlspartner sourceid veh wl* classtype adsredirect from', item: /^\/ip\//, itemKeep: 'selected selectedsellerid' }),
  S('Target', 'target.com', { drop: 'lnk afid clkid cpng', item: /\/-\/a-\d+/i, itemKeep: 'preselect' }),
  S('Trendyol', 'trendyol.com', { drop: 'advertitems sourcetype', item: /-p-\d+$/, itemKeep: 'boutiqueid merchantid v' }),
  S('Shopee', 'shopee.*', { drop: 'promotionid publish_id sp_atk xptdk smtt uls_trackid gads_t_sig d_id mmp_pid v4 exp_group' }),
  S('Lazada', 'lazada.*', { drop: 'acm clicktrackinfo laz_* mkttid trafficfrom dsource exlaz laz_token laz_vcc' }),
  S('Flipkart', 'flipkart.com', { drop: '_refid cmpid fm iid lid otracker* pageuid ppn ppt srno ssid store qh affid' }),
  S('Rakuten', 'rakuten.*', { drop: 's-id l-id sc2id scid trflg' }),
  S('Allegro', 'allegro.pl', { drop: 'reco_id sid bi_*' }),
  S('Best Buy', 'bestbuy.com', { drop: 'acampid cmp loc ref mpid intl ksid lsft' }),
  S('Wayfair', 'wayfair.com', { drop: '_eml _emr brcid csnid dcvrid emlid maiid mdlid sltid wfcs refid' }),
  S('Banggood', 'banggood.com', { drop: 'custlinkid p utmid akmclientcountry rmmds' }),
  S('Nike', 'nike.com', { drop: 'cid cp' }),
  S('Samsung', 'samsung.com', { drop: 'cid' }),
  S('Udemy', 'udemy.com', { drop: 'kw btn src' }),
  S('Fiverr', 'fiverr.com', { drop: 'afp agid bta caid context context_alg context_referrer context_type cxd_token funnel imp_id pckg_id pos source ref_ctx_id' }),
  S('Change.org', 'change.org', { drop: 'recruited_by_id recruiter psf_variant share_intent user_flow share_bandit_exp source_location' }),
  S('Kickstarter', 'kickstarter.com', { drop: 'ref total_hits' }),
  S('CNN', 'cnn.com', { drop: 'hpt iid cid refresh' }),
  S('Yemeksepeti', 'yemeksepeti.com', { drop: 'adjust_* clickid' }),
  S('Hepsiburada', 'hepsiburada.com', { drop: 'recommendation_* wt_* pfrom', item: /-pm?-[a-z0-9]+$/i, itemKeep: 'magaza' }),
  S('N11', 'n11.com', { item: /^\/urun\//, itemKeep: 'magaza' }),
  S('Çiçeksepeti', 'ciceksepeti.com', { drop: 'recid listname' }),
  S('Coupang', 'coupang.com', { drop: 'src spec addtag ctag lptag itime pagetype pagevalue wpcid wref wtime redirect traceid mcid placementid clickbeacon contentcategory contentkeyword contenttype subid sourcetype searchid rank isaddedcart' , item: /\/products\/\d+/, itemKeep: 'itemid vendoritemid' }),
  S('Taobao', 'taobao.com tmall.com', { keep: 'id q skuid' }),
  S('Steam', 'steampowered.com steamcommunity.com', { drop: 'snr curator_clanid curator_listid' }),
  S('IKEA', 'ikea.com', { drop: 'itm_* cid' }),
  // Seyahat / diğer
  S('Booking.com', 'booking.com', { drop: 'label sid aid srpvid srepoch ucfs arphpl matching_block_id highlighted_blocks all_sr_blocks sr_order_src hpos hapos from from_sustainable_property_sr sb_price_type sr_pri_blocks gsclid share-* chal_t force_referer soh soz lang_click lang_changed auth_success' }),
  S('Airbnb', 'airbnb.*', { drop: 'source_impression_id previous_page_section_name federated_search_id federated_search_session_id unique_share_id viralityentrypoint s feature share_* slcid pagination_search_id c' }),
  S('Microsoft', 'microsoft.com office.com msn.com xbox.com', { drop: 'ocid icid cvid wt.mc_id ei pc rtc epi ranmid irclickid cid' }),
  S('GitHub', 'github.com', { drop: 'ref_cta ref_loc ref_page email_token email_source notification_referrer_id' }),
  S('Figma', 'figma.com', { drop: 't fuid' }),
  S('Notion', 'notion.so notion.site', { drop: 'pvs source showmoveto saveparent' }),
  S('Dropbox', 'dropbox.com', { drop: 'st e oref' }),
  S('Canva', 'canva.com', { drop: 'utlid ui' }),
  S('WhatsApp', 'whatsapp.com wa.me', { keep: 'text phone type url abid' }),
];

// keep listeleri yalnızca sitenin kendi sayfalarında uygulanır; api., cdn., studio., ads. gibi alt alanlarda
// yalnızca bilinen takip parametreleri silinir.
export const PAGE_SUB = /^((www|m|mobile|mbasic|web|touch|lite|old|new|np|open|music|clips|smile|[a-z]{2}|[a-z]{2}-[a-z]{2})\.)?$/;

// ---- Kısa linkler: gerçek adres yalnızca internetten öğrenilebilir ------------
export const SHORT = [
  [/^(vm|vt)\.tiktok\.com$/, 'TikTok'], [/^(www\.)?tiktok\.com$/, 'TikTok', /^\/t\//],
  [/^t\.co$/, 'X'], [/^(www\.)?instagram\.com$/, 'Instagram', /^\/share\//],
  [/^(www\.|m\.)?facebook\.com$/, 'Facebook', /^\/share\//], [/^fb\.(me|watch)$/, 'Facebook'],
  [/^(www\.)?reddit\.com$/, 'Reddit', /^\/(r|u|user)\/[^/]+\/s\//], [/^reddit\.app\.link$/, 'Reddit'], [/^pin\.it$/, 'Pinterest'],
  [/^(spotify\.link|spoti\.fi|spotify\.app\.link)$/, 'Spotify'], [/^on\.soundcloud\.com$/, 'SoundCloud'], [/^link\.deezer\.com$/, 'Deezer'],
  [/^(amzn\.(to|eu|asia|in)|a\.co)$/, 'Amazon'], [/^ebay\.(us|to)$/, 'eBay'], [/^(a|s\.click)\.aliexpress\.com$/, 'AliExpress'], [/^(shope\.ee|(br|id|my|ph|sg|th|tw|vn)\.shp\.ee)$/, 'Shopee'], [/^s\.shopee\./, 'Shopee'],
  [/^(share\.)?temu\.(to|com)$/, 'Temu', /^\/[a-z0-9]{8,}$/i], [/^ty\.gl$/, 'Trendyol'], [/^app\.hb\.biz$/, 'Hepsiburada'], [/^sl\.n11\.com$/, 'N11'],
  [/^(maps\.app\.goo\.gl|share\.google|g\.co|search\.app)$/, 'Google'], [/^b23\.tv$/, 'bilibili'], [/^xhslink\.com$/, 'Xiaohongshu'], [/^v\.douyin\.com$/, 'Douyin'],
  [/^lnkd\.in$/, 'LinkedIn'], [/^(www\.)?snapchat\.com$/, 'Snapchat', /^\/t\//], [/^redd\.it$/, 'Reddit'], [/^qr\.ae$/, 'Quora'], [/^flic\.kr$/, 'Flickr'], [/^(etsy\.me)$/, 'Etsy'], [/^(lin\.ee)$/, 'LINE'], [/^naver\.me$/, 'Naver'],
  [/^(bit\.ly|j\.mp|tinyurl\.com|ow\.ly|buff\.ly|goo\.gl|shorturl\.at|rb\.gy|is\.gd|v\.gd|t\.ly|cutt\.ly|dlvr\.it|trib\.al|ift\.tt|tr\.ee|geni\.us|shorter\.me|rebrand\.ly|s\.id|bl\.ink|dub\.sh|x\.gd|hubs\.(ly|li)|wp\.me|forms\.gle|[a-z0-9-]+\.(app\.link|onelink\.me|page\.link|adj\.st|go\.link))$/, 'Kısa link'],
];

// Kısa link açılırken ara durak olan adresler (kullanıcıya uyarı gösterilmez)
export const HOPS = [[/^(www\.)?google\.com$/, /^\/share\.google$/], [/^api\.pinterest\.com$/, /^\/url_shortener\//], [/^([a-z0-9-]+\.)?adj\.st$/, /./]];

// ---- Yönlendirme sarmalayıcıları: asıl adres linkin içinde yazar --------------
// [alan adı, yol, parametreler] veya [alan adı, yol, işlev(yol, sorgu) -> adres]
const rest = (re) => (path) => { const m = re.exec(path); return m && m[1]; };
export const REDIRECTS = [
  ['facebook.com', /^\/(l|flx\/warn)(\.php|\/)?/, 'u'], ['messenger.com', /^\/l\.php/, 'u'], ['l.instagram.com', /./, 'u'], ['l.threads.net', /./, 'u'], ['l.threads.com', /./, 'u'], ['l.wl.co', /./, 'u'],
  ['google.*', /^\/(url|imgres|aclk|pagead\/aclk|local_url)$/, 'q url adurl imgrefurl'], ['googleadservices.com', /./, 'adurl'], ['doubleclick.net', /./, 'adurl ds_dest_url url'],
  ['google.*', /^\/amp\/s\//, rest(/^\/amp\/s\/(.+)/)], ['ampproject.org', /^\/[cv]\/s\//, rest(/^\/[cv]\/s\/(.+)/)],
  ['youtube.com', /^\/redirect$/, 'q'], ['youtube.com', /^\/attribution_link$/, (p, q) => q.u && 'www.youtube.com' + q.u],
  ['out.reddit.com', /./, 'url'], ['click.redditmail.com', /^\/CL0\//, rest(/^\/CL0\/([^/]+)/)],
  ['linkedin.com', /^\/(redir\/redirect|safety\/go|redirect)/, 'url'], ['tiktok.com', /^\/link\/v2/, 'target'], ['pinterest.*', /^\/offsite/, 'url'],
  ['t.umblr.com', /^\/redirect$/, 'z'], ['href.li', /./, (p, q, raw) => raw], ['vk.com', /^\/away\.php$/, 'to'], ['steamcommunity.com', /^\/linkfilter/, 'url u'],
  ['medium.com', /^\/r\/?$/, 'url'], ['slack-redir.net', /^\/link/, 'url'], ['exit.sc', /./, 'url'], ['gate.sc', /./, 'url'], ['link.zhihu.com', /./, 'target'], ['link.juejin.cn', /./, 'target'],
  ['getpocket.com', /^\/redirect/, 'url'], ['curseforge.com', /^\/linkout/, 'remoteurl'], ['deviantart.com', /\/outgoing$/, (p, q, raw) => raw], ['disq.us', /./, (p, q) => q.url && q.url.replace(/:[\w-]{20,}$/, '')],
  ['duckduckgo.com', /^\/l\//, 'uddg'], ['bing.com', /^\/ck\/a/, (p, q) => /^a1/.test(q.u || '') && b64(q.u.slice(2))],
  ['search.yahoo.com', /\/RU=/, rest(/\/RU=([^/]+)/)], ['search.app', /^\/?$/, 'link'],
  // E-posta güvenlik ve takip katmanları (alıcının e-posta adresini taşıyabilirler)
  ['safelinks.protection.outlook.com', /./, 'url'], ['statics.teams.cdn.office.net', /safelinks/, 'url'],
  ['urldefense.com', /^\/v3\/__/, (p, q, raw) => { const m = /^\/v3\/__(.+?)__;/.exec(raw ? p + '?' + raw : p); return m && !m[1].includes('*') && m[1].replace(/^(https?:)\/(?!\/)/, '$1//'); }],
  ['urldefense.proofpoint.com', /^\/v2\//, (p, q) => q.u && q.u.replace(/-/g, '%').replace(/_/g, '/')],
  ['awstrack.me', /^\/L0\//, rest(/^\/L0\/([^/]+)/)], ['streaklinks.com', /./, rest(/^\/[^/]+\/(.+)/)], ['mailtrack.io', /./, 'url'],
  ['click.pstmrk.it', /^\/[23]\w*\//, rest(/^\/[23]\w*\/([^/]+)/)], ['outgoing.prod.webservices.mozgcp.net', /^\/v1\//, rest(/^\/v1\/[0-9a-f]+\/(.+)/)],
  // Satış ortaklığı ağları
  ['awin1.com', /./, 'ued p'], ['zenaps.com', /./, 'ued pr'], ['linksynergy.com', /./, 'murl'], ['admitad.com', /./, 'ulp'], ['skimresources.com', /./, 'url'], ['redirectingat.com', /./, 'url'],
  ['viglink.com', /./, 'u'], ['tradedoubler.com', /./, 'url _td_deeplink'], ['shareasale.com', /./, 'urllink'], ['webgains.com', /./, 'wgtarget'], ['digidip.net', /./, 'url'], ['effiliation.com', /./, 'url'],
  ['anrdoezrs.net', /./, 'url'], ['dpbolvw.net', /./, 'url'], ['jdoqocy.com', /./, 'url'], ['kqzyfj.com', /./, 'url'], ['tkqlhce.com', /./, 'url'], ['sjv.io', /./, 'u'], ['pxf.io', /./, 'u'], ['7eer.net', /./, 'u'], ['evyy.net', /./, 'u'],
  ['track.adform.net', /./, 'ckurl'], ['partner-ads.com', /./, 'htmlurl'], ['avantlink.com', /./, 'url'], ['srvtrck.com', /./, 'url'], ['exactag.com', /./, 'url'], ['rover.ebay.com', /./, 'mpre'], ['goto.target.com', /./, 'u'], ['goto.walmart.com', /./, 'u'],
  // Uygulama açma linkleri
  ['onelink.me', /./, 'af_web_dp af_r'], ['page.link', /./, 'ofl link'], ['app.adjust.com', /./, 'redirect fallback'], ['adj.st', /./, 'adj_redirect_web adj_fallback'],
].map(([h, p, t]) => [h, p, typeof t === 'string' ? w(t) : t]);

// Küçük base64url çözücü (her ortamda atob yok)
function b64(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '', buf = 0, bits = 0;
  for (const ch of s.replace(/-/g, '+').replace(/_/g, '/')) {
    const i = A.indexOf(ch);
    if (i < 0) break;
    buf = ((buf << 6) | i) & 0xffffff; bits += 6;
    if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 255); }
  }
  return out;
}
